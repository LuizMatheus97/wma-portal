import {
  auth,
  GoogleAuthProvider,
  STATE_DOC_REF,
  signInWithCredential,
  signOut,
  onAuthStateChanged,
  getDoc,
  setDoc,
  onSnapshot
} from './firebase.js';

import {
  DEFAULT_COMPANY_LOGO_DATA_URL,
  DEFAULT_COMPANY_PROFILE,
  ROOT_ADMIN_EMAILS,
  DEFAULT_OPERATORS,
  DEFAULT_EMAIL_TEMPLATES,
  DEFAULT_CLIENTS,
  DEFAULT_SERVICES,
  I18N,
  buildImportedSeedHistory
} from './data.js';

import {
  escapeHtml,
  formatUSD,
  isoToUSDate,
  usDateToIso,
  applyUSPhoneMask,
  isValidEmail,
  isValidUSPhone,
  showToast,
  calcDocTotal
} from './utils.js';

import { createTimesheetController } from './timesheet.js';

const GOOGLE_WEB_CLIENT_ID = "864621756816-0m0igvlhh8n3njdfgauvcuuc3cqq1e6f.apps.googleusercontent.com";

window.applyUSPhoneMask = applyUSPhoneMask;

const STORAGE_KEYS = {
  COMPANY: 'wma_company_v10',
  OPERATORS: 'wma_operators_v10',
  TEMPLATES: 'wma_templates_v10',
  CLIENTS: 'wma_clients_v10',
  SERVICES: 'wma_services_v10',
  HISTORY: 'wma_history_v10',
  TIMESHEET: 'wma_timesheet_v1',
  LOGS: 'wma_logs_v10'
};

let companyProfile = { ...DEFAULT_COMPANY_PROFILE };
let operators = [];
let emailTemplates = [];
let clients = [];
let services = [];
let historyList = [];
let timesheetEntries = [];
let auditLogs = [];

let currentUser = null;
let currentLang = 'pt';
let proposalSendToOC = true;
let clientFormType = 'corporate';
let activeHistoryFilter = 'ALL';
let selectedHistoryUids = new Set();
let emailModalMode = 'single';
let activeEmailModalTemplateId = '';
let isCustomClientMode = false;
let unsubscribeFirestore = null;
let isApplyingRemoteSnapshot = false;

let currentDoc = {
  uid: '',
  type: 'PROPOSAL',
  docNum: '051',
  date: '2026-12-13',
  terms: 'Net 15 days',
  poNum: '',
  notes: '',
  clientUid: 'cli_9476',
  clientType: 'corporate',
  customerId: '9476',
  clientName: 'Toll Brothers Inc',
  project: 'Regency at Kensico Ridge',
  clientAddress: '1 Long View Rd',
  clientCity: 'Mount Pleasant',
  clientState: 'NY',
  clientZip: '10595',
  cmName: 'Kyle Keefer',
  cmEmail: 'kkeefer@tollbrothers.com',
  ocName: 'Patricia Damore',
  ocEmail: 'pdamore@tollbrothers.com',
  personalEmail: '',
  items: [
    { description: 'Week 12/14/2026 to 12/18/2026: General labor, site clean up (interior/exterior), 1 labor', qty: 40, unitPrice: 50.00 }
  ],
  status: 'not_sent'
};

// ==================== TIMESHEET CONTROLLER BRIDGE ====================
const timesheetCtrl = createTimesheetController({
  getTimesheetEntries: () => timesheetEntries,
  setTimesheetEntries: (list) => { timesheetEntries = list; },
  persistTimesheet: async () => {
    localStorage.setItem(STORAGE_KEYS.TIMESHEET, JSON.stringify(timesheetEntries));
    await pushToFirebaseCloud(false);
  },
  getOperators: () => operators,
  getClients: () => clients,
  getHistoryList: () => historyList,
  getCurrentUser: () => currentUser,
  recordAuditLog: (action, target, details) => recordAuditLog(action, target, details),
  openGeneratorWithHours: ({ clientUid, hours, startUS, endUS, jobsiteName }) => {
    const cli = clients.find(c => c.uid === clientUid) || clients[0] || DEFAULT_CLIENTS[0];
    currentDoc = {
      uid: '',
      type: 'INVOICE',
      docNum: getNextDocNumber('INVOICE'),
      date: new Date().toISOString().slice(0, 10),
      terms: companyProfile.defaultTerms || 'Net 15 days',
      poNum: '',
      notes: '',
      clientUid: cli.uid,
      clientType: cli.type,
      customerId: cli.customerId,
      clientName: cli.name,
      project: cli.project || jobsiteName,
      clientAddress: cli.address,
      clientCity: cli.city,
      clientState: cli.state,
      clientZip: cli.zip,
      cmName: cli.cmName,
      cmEmail: cli.cmEmail,
      ocName: cli.ocName,
      ocEmail: cli.ocEmail,
      personalEmail: cli.personalEmail,
      items: [
        {
          description: `Week ${startUS} to ${endUS}: General labor, site clean up (interior/exterior)`,
          qty: hours,
          unitPrice: 50.00
        }
      ],
      status: 'not_sent'
    };
    isCustomClientMode = false;
    switchTab('generator');
    syncStateToForm();
    document.getElementById('input-doc-po').focus();
    showToast(`Invoice #${currentDoc.docNum} criada com ${hours}h! Informe o PO #.`, 'success');
  }
});

window.tsResetForm = () => timesheetCtrl.resetForm();
window.tsSetQuickHours = (h) => timesheetCtrl.setQuickHours(h);
window.tsRefreshInvoices = () => timesheetCtrl.refreshInvoiceDropdownForJobsite();
window.tsSaveEntry = () => timesheetCtrl.saveEntry();
window.tsEditEntry = (id) => timesheetCtrl.editEntry(id);
window.tsDeleteEntry = (id) => timesheetCtrl.deleteEntry(id);
window.tsTogglePaid = (id) => timesheetCtrl.togglePaidStatus(id);
window.tsSetFilterEmployee = (val) => timesheetCtrl.setFilterEmployee(val);
window.tsSetFilterStatus = (val) => timesheetCtrl.setFilterStatus(val);
window.tsRender = () => timesheetCtrl.render();
window.tsSendToInvoice = () => timesheetCtrl.sendFilteredHoursToInvoice();

window.handleTSDateInput = function (el) {
  const digits = el.value.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) el.value = digits;
  else if (digits.length <= 4) el.value = `${digits.slice(0, 2)}/${digits.slice(2)}`;
  else el.value = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
  const iso = usDateToIso(el.value);
  if (iso) document.getElementById('ts-form-date-iso').value = iso;
};

// ==================== FIREBASE CLOUD SYNC & GIS LOGIN ====================
function updateCloudStatusIndicators(state) {
  const loginStatus = document.getElementById('login-cloud-status');
  const headerDot = document.getElementById('header-cloud-dot');
  const headerLabel = document.getElementById('header-cloud-label');

  if (state === 'syncing') {
    if (loginStatus) loginStatus.innerHTML = `<span class="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span><span>Sincronizando...</span>`;
    if (headerDot) headerDot.className = 'w-2 h-2 rounded-full bg-amber-500 animate-pulse';
    if (headerLabel) headerLabel.textContent = 'Sync...';
  } else if (state === 'connected') {
    if (loginStatus) loginStatus.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-500"></span><span class="text-emerald-700">Firebase Conectado</span>`;
    if (headerDot) headerDot.className = 'w-2 h-2 rounded-full bg-emerald-500';
    if (headerLabel) headerLabel.textContent = 'Firebase Sync';
  } else if (state === 'error') {
    if (loginStatus) loginStatus.innerHTML = `<span class="w-2 h-2 rounded-full bg-red-500"></span><span class="text-red-600">Erro Firebase (Cache Local)</span>`;
    if (headerDot) headerDot.className = 'w-2 h-2 rounded-full bg-red-500';
    if (headerLabel) headerLabel.textContent = 'Offline';
  }
}

async function handleGoogleCredentialResponse(response) {
  try {
    const credential = GoogleAuthProvider.credential(response.credential);
    await signInWithCredential(auth, credential);
  } catch (err) {
    console.error('GIS Sign-In error:', err);
    const errBanner = document.getElementById('login-error-banner');
    errBanner.classList.remove('hidden');
    document.getElementById('login-error-title').textContent = 'Erro ao conectar com Google';
    document.getElementById('login-error-text').textContent = err.message;
  }
}

function initGoogleSignInButton() {
  const container = document.getElementById('google-gsi-btn-container');
  if (!container || !window.google || !window.google.accounts) {
    setTimeout(initGoogleSignInButton, 250);
    return;
  }
  window.google.accounts.id.initialize({
    client_id: GOOGLE_WEB_CLIENT_ID,
    callback: handleGoogleCredentialResponse,
    auto_select: false,
    cancel_on_tap_outside: true
  });
  container.innerHTML = '';
  window.google.accounts.id.renderButton(container, {
    theme: 'filled_black',
    size: 'large',
    shape: 'pill',
    width: 310,
    text: 'signin_with',
    logo_alignment: 'left'
  });
}

async function pushToFirebaseCloud(notify = false) {
  if (isApplyingRemoteSnapshot || !auth.currentUser) return;
  updateCloudStatusIndicators('syncing');
  try {
    const payload = {
      companyProfile,
      operators,
      emailTemplates,
      clients,
      services,
      historyList,
      timesheetEntries,
      auditLogs: auditLogs.slice(0, 300),
      updatedAt: new Date().toISOString(),
      updatedBy: auth.currentUser.email || ''
    };
    await setDoc(STATE_DOC_REF, payload, { merge: true });
    updateCloudStatusIndicators('connected');
    if (notify) showToast('Sincronizado com o Firebase!', 'success');
  } catch (err) {
    console.error('Firebase push error:', err);
    updateCloudStatusIndicators('error');
    if (notify) showToast('Erro ao salvar no Firebase: ' + err.message, 'error');
  }
}

function applyRemoteDataToLocal(remote) {
  if (!remote) return;
  isApplyingRemoteSnapshot = true;
  try {
    if (remote.companyProfile) {
      companyProfile = { ...DEFAULT_COMPANY_PROFILE, ...remote.companyProfile };
      if (!companyProfile.logoDataUrl) companyProfile.logoDataUrl = DEFAULT_COMPANY_LOGO_DATA_URL;
      localStorage.setItem(STORAGE_KEYS.COMPANY, JSON.stringify(companyProfile));
    }
    if (Array.isArray(remote.operators) && remote.operators.length > 0) {
      operators = remote.operators;
      localStorage.setItem(STORAGE_KEYS.OPERATORS, JSON.stringify(operators));
    }
    if (Array.isArray(remote.emailTemplates) && remote.emailTemplates.length > 0) {
      emailTemplates = remote.emailTemplates;
      localStorage.setItem(STORAGE_KEYS.TEMPLATES, JSON.stringify(emailTemplates));
    }
    if (Array.isArray(remote.clients) && remote.clients.length > 0) {
      clients = remote.clients;
      localStorage.setItem(STORAGE_KEYS.CLIENTS, JSON.stringify(clients));
    }
    if (Array.isArray(remote.services) && remote.services.length > 0) {
      services = remote.services;
      localStorage.setItem(STORAGE_KEYS.SERVICES, JSON.stringify(services));
    }
    if (Array.isArray(remote.historyList) && remote.historyList.length > 0) {
      historyList = remote.historyList;
      localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(historyList));
    }
    if (Array.isArray(remote.timesheetEntries)) {
      timesheetEntries = remote.timesheetEntries;
      localStorage.setItem(STORAGE_KEYS.TIMESHEET, JSON.stringify(timesheetEntries));
    }
    if (Array.isArray(remote.auditLogs)) {
      auditLogs = remote.auditLogs;
      localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(auditLogs));
    }
    applyCompanyBrandingToUI();
    populateGeneratorDropdowns();
    renderHistoryTable();
    if (!document.getElementById('view-timesheet').classList.contains('hidden')) {
      timesheetCtrl.populateDropdowns();
      timesheetCtrl.render();
    }
    if (!document.getElementById('view-clients').classList.contains('hidden')) renderClientsTable();
    if (!document.getElementById('view-services').classList.contains('hidden')) renderServicesTable();
    if (!document.getElementById('view-operators').classList.contains('hidden')) renderOperatorsTable();
    if (!document.getElementById('view-logs').classList.contains('hidden')) renderAuditLogsTable();
  } finally {
    isApplyingRemoteSnapshot = false;
  }
}

async function initFirebaseSyncAndAuthCheck(fbUser) {
  updateCloudStatusIndicators('syncing');
  let latestOperators = [...operators];

  try {
    const snap = await getDoc(STATE_DOC_REF);
    if (snap.exists()) {
      const remoteData = snap.data();
      applyRemoteDataToLocal(remoteData);
      if (Array.isArray(remoteData.operators)) {
        latestOperators = [...remoteData.operators];
      }
    } else {
      await pushToFirebaseCloud(false);
    }

    if (unsubscribeFirestore) unsubscribeFirestore();
    unsubscribeFirestore = onSnapshot(STATE_DOC_REF, (docSnap) => {
      if (docSnap.exists() && !docSnap.metadata.hasPendingWrites) {
        applyRemoteDataToLocal(docSnap.data());
        updateCloudStatusIndicators('connected');
      }
    });

    updateCloudStatusIndicators('connected');
  } catch (err) {
    console.error('Firestore init error:', err);
    updateCloudStatusIndicators('error');
  }

  const emailLower = (fbUser.email || '').trim().toLowerCase();
  let matchedOp = latestOperators.find(o => (o.email || '').trim().toLowerCase() === emailLower);

  if (!matchedOp && ROOT_ADMIN_EMAILS.includes(emailLower)) {
    matchedOp = {
      id: 'op_' + fbUser.uid.slice(0, 8),
      name: fbUser.displayName || emailLower.split('@')[0],
      role: emailLower === 'wma.serviceshome@gmail.com' ? 'Owner' : 'Operations Manager',
      email: fbUser.email,
      cell: '(475) 313-8552',
      active: true,
      isAdmin: true
    };
    operators = [...latestOperators, matchedOp];
    await saveOperatorsDB();
  }

  if (!matchedOp || matchedOp.active === false) {
    if (!matchedOp) {
      const freshSnap = await getDoc(STATE_DOC_REF);
      const currentDbOps = (freshSnap.exists() && Array.isArray(freshSnap.data().operators))
        ? freshSnap.data().operators
        : latestOperators;

      const alreadyQueued = currentDbOps.some(o => (o.email || '').trim().toLowerCase() === emailLower);
      if (!alreadyQueued) {
        operators = [
          ...currentDbOps,
          {
            id: 'op_' + fbUser.uid.slice(0, 8),
            name: fbUser.displayName || emailLower,
            role: 'Pendente de Aprovação',
            email: fbUser.email,
            cell: '',
            active: false,
            isAdmin: false
          }
        ];
        await setDoc(STATE_DOC_REF, { operators }, { merge: true });
      }
    }
    const errBanner = document.getElementById('login-error-banner');
    errBanner.classList.remove('hidden');
    document.getElementById('login-error-title').textContent = 'Acesso Pendente de Autorização';
    document.getElementById('login-error-text').innerHTML = `O e-mail <strong>${escapeHtml(fbUser.email)}</strong> aguarda liberação do administrador. <button type="button" onclick="logoutOperator()" class="underline font-extrabold ml-1">Sair / Trocar conta</button>`;
    return;
  }

  document.getElementById('login-error-banner').classList.add('hidden');
  currentUser = { ...matchedOp, photoURL: fbUser.photoURL || '' };
  document.getElementById('login-screen').classList.add('hidden');
  applyAuthenticatedUserUI();
  recordAuditLog('LOGIN_GOOGLE', currentUser.name, `${currentUser.email} (${currentUser.role})`);
  showToast(currentLang === 'pt' ? `Bem-vindo, ${currentUser.name}!` : `Welcome, ${currentUser.name}!`, 'success');
}

window.manualFirebaseSync = async function () {
  await pushToFirebaseCloud(true);
};

window.logoutOperator = async function () {
  if (currentUser) recordAuditLog('LOGOUT', currentUser.name, 'Session ended');
  if (unsubscribeFirestore) {
    unsubscribeFirestore();
    unsubscribeFirestore = null;
  }
  await signOut(auth);
  if (window.google && window.google.accounts && window.google.accounts.id) {
    window.google.accounts.id.disableAutoSelect();
  }
  currentUser = null;
  document.getElementById('login-error-banner').classList.add('hidden');
  document.getElementById('login-screen').classList.remove('hidden');
  initGoogleSignInButton();
};

onAuthStateChanged(auth, async (fbUser) => {
  if (fbUser) {
    await initFirebaseSyncAndAuthCheck(fbUser);
  } else {
    currentUser = null;
    document.getElementById('login-screen').classList.remove('hidden');
    initGoogleSignInButton();
  }
});

function loadAllLocalCache() {
  try {
    const storedComp = JSON.parse(localStorage.getItem(STORAGE_KEYS.COMPANY) || 'null');
    companyProfile = storedComp ? { ...DEFAULT_COMPANY_PROFILE, ...storedComp } : { ...DEFAULT_COMPANY_PROFILE };
    if (!companyProfile.logoDataUrl) companyProfile.logoDataUrl = DEFAULT_COMPANY_LOGO_DATA_URL;

    const storedOps = JSON.parse(localStorage.getItem(STORAGE_KEYS.OPERATORS) || 'null');
    operators = Array.isArray(storedOps) && storedOps.length > 0 ? storedOps : JSON.parse(JSON.stringify(DEFAULT_OPERATORS));

    const storedTpls = JSON.parse(localStorage.getItem(STORAGE_KEYS.TEMPLATES) || 'null');
    emailTemplates = Array.isArray(storedTpls) && storedTpls.length > 0 ? storedTpls : JSON.parse(JSON.stringify(DEFAULT_EMAIL_TEMPLATES));

    const storedClients = JSON.parse(localStorage.getItem(STORAGE_KEYS.CLIENTS) || 'null');
    clients = Array.isArray(storedClients) && storedClients.length > 0 ? storedClients : JSON.parse(JSON.stringify(DEFAULT_CLIENTS));

    const storedServices = JSON.parse(localStorage.getItem(STORAGE_KEYS.SERVICES) || 'null');
    services = Array.isArray(storedServices) && storedServices.length > 0 ? storedServices : JSON.parse(JSON.stringify(DEFAULT_SERVICES));

    const storedHistory = JSON.parse(localStorage.getItem(STORAGE_KEYS.HISTORY) || 'null');
    historyList = Array.isArray(storedHistory) && storedHistory.length > 0 ? storedHistory : buildImportedSeedHistory();

    const storedTS = JSON.parse(localStorage.getItem(STORAGE_KEYS.TIMESHEET) || 'null');
    timesheetEntries = Array.isArray(storedTS) ? storedTS : [];

    const storedLogs = JSON.parse(localStorage.getItem(STORAGE_KEYS.LOGS) || 'null');
    auditLogs = Array.isArray(storedLogs) ? storedLogs : [];
  } catch (err) {
    companyProfile = { ...DEFAULT_COMPANY_PROFILE };
    operators = JSON.parse(JSON.stringify(DEFAULT_OPERATORS));
    emailTemplates = JSON.parse(JSON.stringify(DEFAULT_EMAIL_TEMPLATES));
    clients = JSON.parse(JSON.stringify(DEFAULT_CLIENTS));
    services = JSON.parse(JSON.stringify(DEFAULT_SERVICES));
    historyList = buildImportedSeedHistory();
    timesheetEntries = [];
    auditLogs = [];
  }
}

async function saveOperatorsDB() { localStorage.setItem(STORAGE_KEYS.OPERATORS, JSON.stringify(operators)); await pushToFirebaseCloud(false); }
async function saveTemplatesDB() { localStorage.setItem(STORAGE_KEYS.TEMPLATES, JSON.stringify(emailTemplates)); await pushToFirebaseCloud(false); }
async function saveClientsDB() { localStorage.setItem(STORAGE_KEYS.CLIENTS, JSON.stringify(clients)); await pushToFirebaseCloud(false); }
async function saveServicesDB() { localStorage.setItem(STORAGE_KEYS.SERVICES, JSON.stringify(services)); await pushToFirebaseCloud(false); }
async function saveHistoryDB() { localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(historyList)); await pushToFirebaseCloud(false); }
async function saveLogsDB() { localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(auditLogs)); await pushToFirebaseCloud(false); }

// ==================== DATES & INPUT HANDLERS ====================
window.handleUSDateTextInput = function (el) {
  const digits = el.value.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) el.value = digits;
  else if (digits.length <= 4) el.value = `${digits.slice(0, 2)}/${digits.slice(2)}`;
  else el.value = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;

  const iso = usDateToIso(el.value);
  if (iso) {
    currentDoc.date = iso;
    document.getElementById('input-doc-date-picker').value = iso;
    renderLivePreview();
  }
};

window.normalizeUSDateTextInput = function (el) {
  const iso = usDateToIso(el.value);
  if (iso) {
    currentDoc.date = iso;
    el.value = isoToUSDate(iso);
    renderLivePreview();
  } else if (currentDoc.date) {
    el.value = isoToUSDate(currentDoc.date);
  }
};

window.triggerHiddenDatePicker = function () {
  const picker = document.getElementById('input-doc-date-picker');
  if (currentDoc.date) picker.value = currentDoc.date;
  if (typeof picker.showPicker === 'function') picker.showPicker();
  else picker.click();
};

window.handleHiddenDatePicked = function (isoVal) {
  if (!isoVal) return;
  currentDoc.date = isoVal;
  document.getElementById('input-doc-date-us').value = isoToUSDate(isoVal);
  renderLivePreview();
};

function recordAuditLog(action, target, details) {
  const now = new Date();
  const timestamp = now.toLocaleDateString('pt-BR') + ' ' + now.toLocaleTimeString('pt-BR');
  auditLogs.unshift({
    id: 'log_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    timestamp,
    operatorName: currentUser ? currentUser.name : 'Sistema',
    operatorEmail: currentUser ? currentUser.email : '',
    action,
    target,
    details
  });
  if (auditLogs.length > 300) auditLogs = auditLogs.slice(0, 300);
  saveLogsDB();
}

function applyAuthenticatedUserUI() {
  if (!currentUser) return;
  const initials = currentUser.name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const photoEl = document.getElementById('header-user-photo');
  const avatarEl = document.getElementById('header-user-avatar');

  if (currentUser.photoURL) {
    photoEl.src = currentUser.photoURL;
    photoEl.classList.remove('hidden');
    avatarEl.classList.add('hidden');
  } else {
    avatarEl.textContent = initials;
    avatarEl.classList.remove('hidden');
    photoEl.classList.add('hidden');
  }

  document.getElementById('header-user-name').textContent = currentUser.name;
  document.getElementById('header-user-role').textContent = currentUser.role;

  const isAdmin = !!currentUser.isAdmin;
  document.getElementById('dropdown-admin-wrap').classList.toggle('hidden', !isAdmin);
  const mAdmBtn = document.getElementById('m-tab-admin');
  if (mAdmBtn) mAdmBtn.classList.toggle('opacity-40', !isAdmin);

  if (!isAdmin && ['company', 'operators', 'logs'].some(v => !document.getElementById(`view-${v}`).classList.contains('hidden'))) {
    switchTab('generator');
  }
}

// ==================== OWN PROFILE MODAL ====================
window.openOwnProfileModal = function () {
  if (!currentUser) return;
  document.getElementById('own-profile-error').classList.add('hidden');
  document.getElementById('profile-edit-name').value = currentUser.name || '';
  document.getElementById('profile-readonly-role').value = currentUser.role || '';
  document.getElementById('profile-edit-email').value = currentUser.email || '';
  document.getElementById('profile-edit-cell').value = currentUser.cell || '';
  document.getElementById('own-profile-modal').classList.remove('hidden');
  if (window.lucide) lucide.createIcons();
};

window.closeOwnProfileModal = function () {
  document.getElementById('own-profile-modal').classList.add('hidden');
};

window.saveOwnProfile = async function () {
  if (!currentUser) return;
  const name = document.getElementById('profile-edit-name').value.trim();
  const cell = document.getElementById('profile-edit-cell').value.trim();
  const errEl = document.getElementById('own-profile-error');

  if (!name) {
    errEl.textContent = 'Informe seu nome.';
    errEl.classList.remove('hidden');
    return;
  }
  if (!isValidUSPhone(cell)) {
    errEl.textContent = 'O telefone deve ter 10 dígitos no formato (XXX) XXX-XXXX.';
    errEl.classList.remove('hidden');
    return;
  }

  errEl.classList.add('hidden');
  const idx = operators.findIndex(o => o.id === currentUser.id);
  if (idx >= 0) {
    operators[idx].name = name;
    operators[idx].cell = cell;
    currentUser = { ...currentUser, name, cell };
    await saveOperatorsDB();
  }
  applyAuthenticatedUserUI();
  recordAuditLog('UPDATED_OWN_PROFILE', currentUser.name, `Cell: ${cell}`);
  closeOwnProfileModal();
  showToast('Perfil atualizado!', 'success');
};

// ==================== NAVIGATION, DROPDOWNS & MOBILE SHEET ====================
window.toggleTopDropdown = function (name) {
  const ids = ['cadastros', 'admin', 'user'];
  ids.forEach(id => {
    const el = document.getElementById(`menu-${id}`);
    if (el) {
      if (id === name) el.classList.toggle('hidden');
      else el.classList.add('hidden');
    }
  });
};

window.closeAllTopDropdowns = function () {
  ['cadastros', 'admin', 'user'].forEach(id => {
    const el = document.getElementById(`menu-${id}`);
    if (el) el.classList.add('hidden');
  });
};

document.addEventListener('click', (e) => {
  if (!e.target.closest('#dropdown-cadastros-wrap') && !e.target.closest('#dropdown-admin-wrap') && !e.target.closest('#dropdown-user-wrap')) {
    closeAllTopDropdowns();
  }
});

window.openMobileSheet = function (section) {
  if (section === 'admin' && !(currentUser && currentUser.isAdmin)) {
    showToast('Acesso restrito a administradores.', 'error');
    return;
  }
  const sheet = document.getElementById('mobile-nav-sheet');
  const titleEl = document.getElementById('mobile-sheet-title');
  const cadEl = document.getElementById('mobile-sheet-cadastros');
  const admEl = document.getElementById('mobile-sheet-admin');

  if (cadEl) cadEl.classList.toggle('hidden', section !== 'cadastros');
  if (admEl) admEl.classList.toggle('hidden', section !== 'admin');
  if (titleEl) titleEl.textContent = section === 'cadastros' ? 'Cadastros' : 'Administração';
  if (sheet) sheet.classList.remove('hidden');
  if (window.lucide) lucide.createIcons();
};

window.closeMobileSheet = function () {
  const sheet = document.getElementById('mobile-nav-sheet');
  if (sheet) sheet.classList.add('hidden');
};

window.switchTab = function (tab) {
  if (['company', 'operators', 'logs'].includes(tab) && !(currentUser && currentUser.isAdmin)) {
    showToast('Acesso restrito a administradores.', 'error');
    return;
  }
  const views = ['generator', 'history', 'timesheet', 'clients', 'services', 'company', 'logs', 'operators'];
  views.forEach(v => {
    const el = document.getElementById(`view-${v}`);
    if (el) el.classList.toggle('hidden', v !== tab);
  });

  // Desktop Top Buttons
  const desktopTabs = ['generator', 'history', 'timesheet'];
  desktopTabs.forEach(t => {
    const btn = document.getElementById(`tab-btn-${t}`);
    if (btn) {
      btn.className = tab === t
        ? 'px-3 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 bg-slate-900 text-white'
        : 'px-3 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 text-slate-600 hover:bg-slate-100';
    }
  });

  // Mobile Bottom Bar Buttons
  const mGen = document.getElementById('m-tab-generator');
  const mHist = document.getElementById('m-tab-history');
  const mTs = document.getElementById('m-tab-timesheet');
  const mCad = document.getElementById('m-tab-cadastros');
  const mAdm = document.getElementById('m-tab-admin');

  if (mGen) mGen.className = `flex flex-col items-center justify-center gap-1 text-[10px] ${tab === 'generator' ? 'font-extrabold text-slate-900' : 'font-bold text-slate-500'}`;
  if (mHist) mHist.className = `relative flex flex-col items-center justify-center gap-1 text-[10px] ${tab === 'history' ? 'font-extrabold text-slate-900' : 'font-bold text-slate-500'}`;
  if (mTs) mTs.className = `flex flex-col items-center justify-center gap-1 text-[10px] ${tab === 'timesheet' ? 'font-extrabold text-slate-900' : 'font-bold text-slate-500'}`;
  if (mCad) mCad.className = `flex flex-col items-center justify-center gap-1 text-[10px] ${['clients', 'services'].includes(tab) ? 'font-extrabold text-slate-900' : 'font-bold text-slate-500'}`;
  if (mAdm) mAdm.className = `flex flex-col items-center justify-center gap-1 text-[10px] ${['company', 'operators', 'logs'].includes(tab) ? 'font-extrabold text-slate-900' : 'font-bold text-slate-500'}`;

  if (tab === 'history') renderHistoryTable();
  if (tab === 'timesheet') {
    timesheetCtrl.resetForm();
    timesheetCtrl.render();
  }
  if (tab === 'clients') renderClientsTable();
  if (tab === 'services') renderServicesTable();
  if (tab === 'company') populateCompanySettingsForm();
  if (tab === 'logs') renderAuditLogsTable();
  if (tab === 'operators') renderOperatorsTable();
  if (window.lucide) lucide.createIcons();

  window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.toggleLanguage = function () {
  currentLang = currentLang === 'pt' ? 'en' : 'pt';
  const pill = document.getElementById('lang-slider-pill');
  pill.style.transform = currentLang === 'en' ? 'translateX(36px)' : 'translateX(0px)';

  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (I18N[currentLang] && I18N[currentLang][key]) {
      el.textContent = I18N[currentLang][key];
    }
  });
};

// ==================== BRANDING & COMPANY SETTINGS ====================
function applyCompanyBrandingToUI() {
  const logo = companyProfile.logoDataUrl || DEFAULT_COMPANY_LOGO_DATA_URL;
  ['login-company-logo', 'nav-company-logo', 'prev-company-logo', 'comp-logo-preview'].forEach(id => {
    const img = document.getElementById(id);
    if (img) img.src = logo;
  });
  document.getElementById('nav-company-short').textContent = companyProfile.shortName || 'WMA Home Solutions';
  renderLivePreview();
}

function populateCompanySettingsForm() {
  const isAdmin = !!(currentUser && currentUser.isAdmin);
  document.getElementById('comp-legal-name').value = companyProfile.legalName || '';
  document.getElementById('comp-short-name').value = companyProfile.shortName || '';
  document.getElementById('comp-address').value = companyProfile.address || '';
  document.getElementById('comp-city').value = companyProfile.city || '';
  document.getElementById('comp-state').value = companyProfile.state || '';
  document.getElementById('comp-zip').value = companyProfile.zip || '';
  document.getElementById('comp-phone').value = companyProfile.phone || '';
  document.getElementById('comp-email').value = companyProfile.email || '';
  document.getElementById('comp-website').value = companyProfile.website || '';
  document.getElementById('comp-terms').value = companyProfile.defaultTerms || '';
  document.getElementById('comp-footer-template').value = companyProfile.footerTemplate || '';
  document.getElementById('comp-signature-template').value = companyProfile.signatureTemplate || DEFAULT_COMPANY_PROFILE.signatureTemplate;

  document.getElementById('comp-footer-template').readOnly = !isAdmin;
  document.getElementById('comp-signature-template').readOnly = !isAdmin;
  document.getElementById('btn-reset-signature').classList.toggle('hidden', !isAdmin);
  document.getElementById('sig-tag-chips').classList.toggle('hidden', !isAdmin);
  document.getElementById('tpl-admin-top-actions').classList.toggle('hidden', !isAdmin);
  document.getElementById('comp-template-editor-box').classList.toggle('hidden', !isAdmin);

  renderCompanyEmailTemplatesList();
  updateCompanyMiniPreview();
}

window.handleCompanyLogoUpload = function (e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    companyProfile.logoDataUrl = reader.result;
    localStorage.setItem(STORAGE_KEYS.COMPANY, JSON.stringify(companyProfile));
    await pushToFirebaseCloud(false);
    applyCompanyBrandingToUI();
    recordAuditLog('UPDATED_LOGO', companyProfile.shortName, 'Uploaded custom company logo');
    showToast('Logo atualizado!', 'success');
  };
  reader.readAsDataURL(file);
};

window.restoreDefaultCompanyLogo = async function () {
  companyProfile.logoDataUrl = DEFAULT_COMPANY_LOGO_DATA_URL;
  localStorage.setItem(STORAGE_KEYS.COMPANY, JSON.stringify(companyProfile));
  await pushToFirebaseCloud(false);
  applyCompanyBrandingToUI();
  showToast('Logo padrão restaurado!', 'info');
};

window.insertFooterTag = function (tag) {
  const inp = document.getElementById('comp-footer-template');
  const start = inp.selectionStart || inp.value.length;
  inp.value = inp.value.slice(0, start) + tag + inp.value.slice(start);
};

window.insertSignatureTag = function (tag) {
  const ta = document.getElementById('comp-signature-template');
  const start = ta.selectionStart || ta.value.length;
  ta.value = ta.value.slice(0, start) + tag + ta.value.slice(start);
  updateCompanyMiniPreview();
};

window.resetDefaultSignatureTemplate = function () {
  document.getElementById('comp-signature-template').value = DEFAULT_COMPANY_PROFILE.signatureTemplate;
  updateCompanyMiniPreview();
};

function renderResolvedSignature(templateOverride) {
  const op = currentUser || operators[0] || DEFAULT_OPERATORS[0];
  const raw = templateOverride !== undefined ? templateOverride : (companyProfile.signatureTemplate || DEFAULT_COMPANY_PROFILE.signatureTemplate);
  const map = {
    '[OPERATOR_NAME]': op.name,
    '[OPERATOR_ROLE]': op.role,
    '[OPERATOR_CELL]': op.cell || '(475) 370-2481',
    '[OPERATOR_EMAIL]': op.email || '',
    '[COMPANY_NAME]': companyProfile.legalName || 'WMA Services And Home Solutions LLC',
    '[COMPANY_SHORT_NAME]': companyProfile.shortName || 'WMA Home Solutions',
    '[COMPANY_WEBSITE]': companyProfile.website || 'www.wmahomesolutions.com',
    '[COMPANY_PHONE]': companyProfile.phone || '(475) 313-8552'
  };
  let resolved = raw;
  Object.keys(map).forEach(k => {
    resolved = resolved.split(k).join(map[k]);
  });
  const html = resolved.replace(/\n/g, '<br>');
  const plainText = resolved.replace(/<[^>]+>/g, '');
  return { html, plainText };
}

window.updateCompanyMiniPreview = function () {
  const tpl = document.getElementById('comp-signature-template').value;
  document.getElementById('comp-sig-live-preview').innerHTML = renderResolvedSignature(tpl).html;
};

window.saveCompanySettings = async function () {
  const isAdmin = !!(currentUser && currentUser.isAdmin);
  companyProfile.legalName = document.getElementById('comp-legal-name').value.trim() || DEFAULT_COMPANY_PROFILE.legalName;
  companyProfile.shortName = document.getElementById('comp-short-name').value.trim() || DEFAULT_COMPANY_PROFILE.shortName;
  companyProfile.address = document.getElementById('comp-address').value.trim();
  companyProfile.city = document.getElementById('comp-city').value.trim();
  companyProfile.state = document.getElementById('comp-state').value.trim().toUpperCase();
  companyProfile.zip = document.getElementById('comp-zip').value.trim();
  companyProfile.phone = document.getElementById('comp-phone').value.trim();
  companyProfile.email = document.getElementById('comp-email').value.trim();
  companyProfile.website = document.getElementById('comp-website').value.trim();
  companyProfile.defaultTerms = document.getElementById('comp-terms').value.trim() || 'Net 15 days';

  if (isAdmin) {
    companyProfile.footerTemplate = document.getElementById('comp-footer-template').value.trim() || DEFAULT_COMPANY_PROFILE.footerTemplate;
    companyProfile.signatureTemplate = document.getElementById('comp-signature-template').value;
  }

  localStorage.setItem(STORAGE_KEYS.COMPANY, JSON.stringify(companyProfile));
  await pushToFirebaseCloud(false);
  applyCompanyBrandingToUI();
  recordAuditLog('UPDATED_COMPANY_SETTINGS', companyProfile.shortName, 'Updated company profile & templates');
  showToast('Configurações salvas!', 'success');
};

// ==================== ADMIN EMAIL TEMPLATES ====================
function renderCompanyEmailTemplatesList() {
  const listEl = document.getElementById('comp-templates-list');
  const isAdmin = !!(currentUser && currentUser.isAdmin);
  listEl.innerHTML = emailTemplates.map(t => `
    <div class="bg-white rounded-xl p-3 border border-slate-200 flex items-center justify-between gap-2">
      <div class="min-w-0">
        <div class="flex items-center gap-1.5 flex-wrap">
          <span class="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-extrabold text-slate-700">${escapeHtml(t.category)}</span>
          <span class="font-extrabold text-slate-900 truncate">${escapeHtml(t.name)}</span>
          ${t.isDefault ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-extrabold">PADRÃO</span>' : ''}
        </div>
        <p class="text-[11px] text-slate-500 truncate mt-0.5">${escapeHtml(t.subject)}</p>
      </div>
      ${isAdmin ? `
        <div class="flex items-center gap-1 shrink-0">
          <button type="button" onclick="editEmailTemplate('${t.id}')" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-700">Editar</button>
          <button type="button" onclick="deleteEmailTemplate('${t.id}')" class="px-2.5 py-1.5 rounded-lg text-red-600 hover:bg-red-50 font-bold">✕</button>
        </div>
      ` : ''}
    </div>
  `).join('');
}

window.resetEmailTemplateEditor = function () {
  document.getElementById('tpl-edit-id').value = '';
  document.getElementById('tpl-form-name').value = '';
  document.getElementById('tpl-form-category').value = 'PROPOSAL';
  document.getElementById('tpl-form-subject').value = '';
  document.getElementById('tpl-form-body').value = '';
  document.getElementById('tpl-form-is-default').checked = false;
};

window.editEmailTemplate = function (id) {
  const t = emailTemplates.find(x => x.id === id);
  if (!t) return;
  document.getElementById('tpl-edit-id').value = t.id;
  document.getElementById('tpl-form-name').value = t.name;
  document.getElementById('tpl-form-category').value = t.category;
  document.getElementById('tpl-form-subject').value = t.subject;
  document.getElementById('tpl-form-body').value = t.body;
  document.getElementById('tpl-form-is-default').checked = !!t.isDefault;
};

window.saveEmailTemplateForm = async function () {
  if (!currentUser || !currentUser.isAdmin) return;
  const editId = document.getElementById('tpl-edit-id').value;
  const name = document.getElementById('tpl-form-name').value.trim();
  const category = document.getElementById('tpl-form-category').value;
  const subject = document.getElementById('tpl-form-subject').value.trim();
  const body = document.getElementById('tpl-form-body').value.trim();
  const isDefault = document.getElementById('tpl-form-is-default').checked;

  if (!name || !subject || !body) {
    showToast('Preencha todos os campos do modelo.', 'error');
    return;
  }
  if (isDefault) {
    emailTemplates.forEach(t => { if (t.category === category) t.isDefault = false; });
  }
  if (editId) {
    const idx = emailTemplates.findIndex(t => t.id === editId);
    if (idx >= 0) emailTemplates[idx] = { ...emailTemplates[idx], name, category, subject, body, isDefault };
  } else {
    emailTemplates.push({ id: 'tpl_' + Date.now(), name, category, subject, body, isDefault });
  }
  await saveTemplatesDB();
  renderCompanyEmailTemplatesList();
  resetEmailTemplateEditor();
  showToast('Modelo de e-mail salvo!', 'success');
};

window.deleteEmailTemplate = async function (id) {
  if (!currentUser || !currentUser.isAdmin) return;
  emailTemplates = emailTemplates.filter(t => t.id !== id);
  await saveTemplatesDB();
  renderCompanyEmailTemplatesList();
};

window.resetEmailTemplatesToDefaults = async function () {
  if (!currentUser || !currentUser.isAdmin) return;
  emailTemplates = JSON.parse(JSON.stringify(DEFAULT_EMAIL_TEMPLATES));
  await saveTemplatesDB();
  renderCompanyEmailTemplatesList();
  showToast('Modelos restaurados!', 'info');
};

// ==================== GENERATOR & US LETTER PREVIEW ====================
function getNextDocNumber(type) {
  const nums = historyList
    .filter(d => d.type === type)
    .map(d => parseInt(String(d.docNum).replace(/\D/g, ''), 10))
    .filter(n => !isNaN(n));
  const max = nums.length > 0 ? Math.max(...nums) : (type === 'PROPOSAL' ? 50 : 47);
  return String(max + 1).padStart(3, '0');
}

function populateGeneratorDropdowns() {
  const cliSel = document.getElementById('select-client-preset');
  cliSel.innerHTML = clients.map(c => {
    const idTag = c.customerId ? `[${c.customerId}] ` : '';
    const projTag = c.project ? ` — ${c.project}` : '';
    return `<option value="${c.uid}">${escapeHtml(idTag + c.name + projTag)}</option>`;
  }).join('') + `<option value="__CUSTOM__">+ Cliente Avulso / Personalizado</option>`;

  const srvSel = document.getElementById('select-service-quick');
  srvSel.innerHTML = `<option value="">${I18N[currentLang].opt_add_preset}</option>` +
    services.map(s => `<option value="${s.id}">${escapeHtml(s.code)} — ${escapeHtml(s.name)} (${formatUSD(s.qty * s.unitPrice)})</option>`).join('');
}

window.setDocType = function (type) {
  currentDoc.type = type;
  if (type === 'PROPOSAL') currentDoc.poNum = '';
  if (!currentDoc.uid) currentDoc.docNum = getNextDocNumber(type);
  syncStateToForm();
};

window.startNewBlankDocument = function () {
  const firstCli = clients[0] || DEFAULT_CLIENTS[0];
  currentDoc = {
    uid: '',
    type: currentDoc.type,
    docNum: getNextDocNumber(currentDoc.type),
    date: new Date().toISOString().slice(0, 10),
    terms: companyProfile.defaultTerms || 'Net 15 days',
    poNum: '',
    notes: '',
    clientUid: firstCli.uid,
    clientType: firstCli.type,
    customerId: firstCli.customerId,
    clientName: firstCli.name,
    project: firstCli.project,
    clientAddress: firstCli.address,
    clientCity: firstCli.city,
    clientState: firstCli.state,
    clientZip: firstCli.zip,
    cmName: firstCli.cmName,
    cmEmail: firstCli.cmEmail,
    ocName: firstCli.ocName,
    ocEmail: firstCli.ocEmail,
    personalEmail: firstCli.personalEmail,
    items: [{ description: 'Week 12/14/2026 to 12/18/2026: General labor, site clean up (interior/exterior), 1 labor', qty: 40, unitPrice: 50 }],
    status: 'not_sent'
  };
  isCustomClientMode = false;
  syncStateToForm();
};

window.onSelectClientPreset = function (uid) {
  if (uid === '__CUSTOM__') {
    isCustomClientMode = true;
    currentDoc.clientUid = '__CUSTOM__';
    currentDoc.clientType = 'personal';
    document.getElementById('client-readonly-summary').classList.add('hidden');
    document.getElementById('custom-client-fields').classList.remove('hidden');
    syncFormToState();
    return;
  }

  isCustomClientMode = false;
  const c = clients.find(x => x.uid === uid);
  if (!c) return;
  currentDoc.clientUid = c.uid;
  currentDoc.clientType = c.type;
  currentDoc.customerId = c.customerId;
  currentDoc.clientName = c.name;
  currentDoc.project = c.project;
  currentDoc.clientAddress = c.address;
  currentDoc.clientCity = c.city;
  currentDoc.clientState = c.state;
  currentDoc.clientZip = c.zip;
  currentDoc.cmName = c.cmName;
  currentDoc.cmEmail = c.cmEmail;
  currentDoc.ocName = c.ocName;
  currentDoc.ocEmail = c.ocEmail;
  currentDoc.personalEmail = c.personalEmail;

  updateClientSummaryCard();
  renderLivePreview();
};

function updateClientSummaryCard() {
  const summaryEl = document.getElementById('client-readonly-summary');
  const customEl = document.getElementById('custom-client-fields');
  if (isCustomClientMode) {
    summaryEl.classList.add('hidden');
    customEl.classList.remove('hidden');
    return;
  }
  summaryEl.classList.remove('hidden');
  customEl.classList.add('hidden');

  const idPrefix = currentDoc.customerId ? `[${currentDoc.customerId}] ` : '';
  document.getElementById('summary-client-title').textContent = `${idPrefix}${currentDoc.clientName}`;
  document.getElementById('summary-client-project').textContent = currentDoc.project || '';
  document.getElementById('summary-client-project').classList.toggle('hidden', !currentDoc.project);

  const addrLine = [currentDoc.clientAddress, [currentDoc.clientCity, currentDoc.clientState].filter(Boolean).join(', '), currentDoc.clientZip].filter(Boolean).join(' ');
  document.getElementById('summary-client-addr').textContent = addrLine;

  const contactsEl = document.getElementById('summary-contacts-row');
  if (currentDoc.clientType === 'personal') {
    contactsEl.innerHTML = currentDoc.personalEmail
      ? `<span><strong>Email:</strong> ${escapeHtml(currentDoc.personalEmail)}</span>`
      : `<span class="text-slate-400">Cliente Pessoal</span>`;
  } else {
    const parts = [];
    if (currentDoc.cmName) parts.push(`<span><strong>CM:</strong> ${escapeHtml(currentDoc.cmName)}</span>`);
    if (currentDoc.ocName) parts.push(`<span><strong>OC:</strong> ${escapeHtml(currentDoc.ocName)}</span>`);
    contactsEl.innerHTML = parts.length > 0 ? parts.join('') : `<span class="text-slate-400">Sem CM/OC vinculado</span>`;
  }
}

window.editSelectedClientInTab = function () {
  const targetUid = currentDoc.clientUid;
  switchTab('clients');
  if (targetUid && targetUid !== '__CUSTOM__') editClientRow(targetUid);
};

function syncStateToForm() {
  const isProp = currentDoc.type === 'PROPOSAL';
  document.getElementById('btn-type-proposal').className = isProp
    ? 'py-2.5 rounded-lg text-xs font-black transition bg-blue-700 text-white shadow-2xs'
    : 'py-2.5 rounded-lg text-xs font-black transition text-slate-600 hover:text-slate-900';
  document.getElementById('btn-type-invoice').className = !isProp
    ? 'py-2.5 rounded-lg text-xs font-black transition bg-emerald-700 text-white shadow-2xs'
    : 'py-2.5 rounded-lg text-xs font-black transition text-slate-600 hover:text-slate-900';

  document.getElementById('lbl-doc-num').textContent = isProp ? 'Proposal #' : 'Invoice #';
  document.getElementById('input-doc-num').value = currentDoc.docNum;
  document.getElementById('input-doc-date-us').value = isoToUSDate(currentDoc.date);
  document.getElementById('input-doc-date-picker').value = currentDoc.date || '';
  document.getElementById('input-doc-terms').value = currentDoc.terms;

  const poWrap = document.getElementById('po-input-wrapper');
  const termsWrap = document.getElementById('terms-input-wrapper');
  poWrap.classList.toggle('hidden', isProp);
  termsWrap.classList.toggle('col-span-2', isProp);
  document.getElementById('input-doc-po').value = isProp ? '' : (currentDoc.poNum || '');

  document.getElementById('input-doc-notes').value = currentDoc.notes || '';
  document.getElementById('btn-convert-to-invoice').classList.toggle('hidden', !isProp);

  populateGeneratorDropdowns();
  document.getElementById('select-client-preset').value = isCustomClientMode ? '__CUSTOM__' : (currentDoc.clientUid || clients[0]?.uid || '');
  updateClientSummaryCard();
  renderItemsEditor();
  renderLivePreview();
}

window.syncFormToState = function () {
  const isProp = currentDoc.type === 'PROPOSAL';
  currentDoc.docNum = document.getElementById('input-doc-num').value.trim();
  const parsedIso = usDateToIso(document.getElementById('input-doc-date-us').value);
  if (parsedIso) currentDoc.date = parsedIso;
  currentDoc.terms = document.getElementById('input-doc-terms').value.trim();
  currentDoc.poNum = isProp ? '' : document.getElementById('input-doc-po').value.trim();
  currentDoc.notes = document.getElementById('input-doc-notes').value;

  if (isCustomClientMode) {
    currentDoc.customerId = document.getElementById('input-custom-id').value.trim();
    currentDoc.clientName = document.getElementById('input-custom-name').value.trim();
    currentDoc.project = document.getElementById('input-custom-project').value.trim();
    currentDoc.clientAddress = document.getElementById('input-custom-address').value.trim();
    currentDoc.clientCity = document.getElementById('input-custom-city').value.trim();
    currentDoc.clientState = document.getElementById('input-custom-state').value.trim().toUpperCase();
    currentDoc.clientZip = document.getElementById('input-custom-zip').value.trim();
    currentDoc.personalEmail = document.getElementById('input-custom-email').value.trim();
  }
  renderLivePreview();
};

window.addServiceFromPreset = function (srvId) {
  const srv = services.find(s => s.id === srvId);
  if (!srv) return;
  currentDoc.items.push({ description: srv.description, qty: srv.qty, unitPrice: srv.unitPrice });
  renderItemsEditor();
  renderLivePreview();
};

window.addBlankItem = function () {
  currentDoc.items.push({ description: '', qty: 1, unitPrice: 0 });
  renderItemsEditor();
  renderLivePreview();
};

window.removeDocItem = function (idx) {
  currentDoc.items.splice(idx, 1);
  renderItemsEditor();
  renderLivePreview();
};

window.updateDocItem = function (idx, field, val) {
  if (!currentDoc.items[idx]) return;
  currentDoc.items[idx][field] = field === 'description' ? val : (parseFloat(val) || 0);
  renderLivePreview();
};

function renderItemsEditor() {
  const container = document.getElementById('items-editor-list');
  container.innerHTML = currentDoc.items.map((item, idx) => `
    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
      <div class="flex items-start justify-between gap-2">
        <textarea rows="2" oninput="updateDocItem(${idx}, 'description', this.value)" placeholder="Descrição do serviço..." class="flex-1 p-2.5 rounded-lg border border-slate-300 bg-white text-xs">${escapeHtml(item.description)}</textarea>
        <div class="flex flex-col gap-1.5">
          <button type="button" onclick="openWeekPickerModal(${idx})" title="Inserir Semana" class="p-2 rounded-lg bg-sky-100 text-sky-700 hover:bg-sky-200">📅</button>
          <button type="button" onclick="removeDocItem(${idx})" title="Remover" class="p-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 font-bold">✕</button>
        </div>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="block text-[10px] font-bold text-slate-500">Qty / Horas</label>
          <input type="number" step="any" value="${item.qty}" oninput="updateDocItem(${idx}, 'qty', this.value)" class="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-bold tabular-nums" />
        </div>
        <div>
          <label class="block text-[10px] font-bold text-slate-500">Unit Price ($)</label>
          <input type="number" step="any" value="${item.unitPrice}" oninput="updateDocItem(${idx}, 'unitPrice', this.value)" class="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-bold tabular-nums" />
        </div>
      </div>
    </div>
  `).join('');
}

window.insertNoteSnippet = function (snippet) {
  const el = document.getElementById('input-doc-notes');
  el.value = el.value ? `${el.value} | ${snippet}` : snippet;
  syncFormToState();
};

function renderLivePreview() {
  const isProp = currentDoc.type === 'PROPOSAL';

  document.getElementById('prev-company-name').textContent = companyProfile.legalName;
  document.getElementById('prev-company-address').textContent = companyProfile.address;
  document.getElementById('prev-company-city-state-zip').textContent = `${companyProfile.city}, ${companyProfile.state} ${companyProfile.zip}`;
  document.getElementById('prev-company-contact').textContent = `Phone: ${companyProfile.phone} | ${companyProfile.email}`;
  const webEl = document.getElementById('prev-company-website');
  if (companyProfile.website && companyProfile.website.trim()) {
    webEl.textContent = companyProfile.website.trim();
    webEl.classList.remove('hidden');
  } else {
    webEl.classList.add('hidden');
  }

  const titleEl = document.getElementById('prev-doc-type-title');
  titleEl.textContent = isProp ? 'PROPOSAL' : 'INVOICE';
  titleEl.className = isProp
    ? 'text-2xl sm:text-3xl font-black tracking-tight text-blue-700 leading-none'
    : 'text-2xl sm:text-3xl font-black tracking-tight text-emerald-700 leading-none';
  document.getElementById('prev-header-doc-num').textContent = `#${currentDoc.docNum || '001'}`;

  const idPrefix = currentDoc.customerId && currentDoc.customerId.trim() ? `${currentDoc.customerId.trim()} - ` : '';
  document.getElementById('prev-client-name-line').textContent = `${idPrefix}${currentDoc.clientName || 'Client Name'}`;

  const projEl = document.getElementById('prev-client-project-line');
  if (currentDoc.project && currentDoc.project.trim()) {
    projEl.textContent = currentDoc.project.trim();
    projEl.classList.remove('hidden');
  } else {
    projEl.classList.add('hidden');
  }

  document.getElementById('prev-client-address').textContent = currentDoc.clientAddress || '';
  const cityStateZip = [currentDoc.clientCity, currentDoc.clientState].filter(Boolean).join(', ') + (currentDoc.clientZip ? ` ${currentDoc.clientZip}` : '');
  document.getElementById('prev-client-city-state-zip').textContent = cityStateZip;

  document.getElementById('prev-meta-date-val').textContent = isoToUSDate(currentDoc.date);
  document.getElementById('prev-meta-terms-val').textContent = currentDoc.terms || 'Net 15 days';

  const poRow = document.getElementById('prev-meta-po-row');
  if (!isProp && currentDoc.poNum && currentDoc.poNum.trim()) {
    poRow.classList.remove('hidden');
    document.getElementById('prev-meta-po-val').textContent = currentDoc.poNum.trim();
  } else {
    poRow.classList.add('hidden');
  }

  const tbody = document.getElementById('prev-items-tbody');
  tbody.innerHTML = currentDoc.items.map(item => {
    const lineTotal = (Number(item.qty) || 0) * (Number(item.unitPrice) || 0);
    return `
      <tr>
        <td class="py-3 pr-3 font-medium text-slate-800 whitespace-pre-line leading-relaxed">${escapeHtml(item.description)}</td>
        <td class="py-3 px-2 text-right font-semibold text-slate-700 tabular-nums align-top">${item.qty}</td>
        <td class="py-3 px-2 text-right font-semibold text-slate-700 tabular-nums align-top">${formatUSD(item.unitPrice)}</td>
        <td class="py-3 pl-2 text-right font-extrabold text-slate-900 tabular-nums align-top">${formatUSD(lineTotal)}</td>
      </tr>
    `;
  }).join('');

  const total = calcDocTotal(currentDoc);
  const subRow = document.getElementById('prev-subtotal-row');
  if (currentDoc.items.length >= 2) {
    subRow.classList.remove('hidden');
    document.getElementById('prev-subtotal-val').textContent = formatUSD(total);
  } else {
    subRow.classList.add('hidden');
  }

  const totalValEl = document.getElementById('prev-total-val');
  totalValEl.className = isProp
    ? 'text-lg font-black text-blue-700 tabular-nums'
    : 'text-lg font-black text-emerald-700 tabular-nums';
  totalValEl.textContent = formatUSD(total);

  const notesBox = document.getElementById('prev-notes-box');
  if (currentDoc.notes && currentDoc.notes.trim()) {
    notesBox.classList.remove('hidden');
    document.getElementById('prev-notes-text').textContent = currentDoc.notes.trim();
  } else {
    notesBox.classList.add('hidden');
  }

  const footerTpl = companyProfile.footerTemplate || DEFAULT_COMPANY_PROFILE.footerTemplate;
  const footerRendered = footerTpl
    .replace(/\[DOC_TYPE\]/g, isProp ? 'proposal' : 'invoice')
    .replace(/\[COMPANY_EMAIL\]/g, companyProfile.email || '')
    .replace(/\[COMPANY_PHONE\]/g, companyProfile.phone || '')
    .replace(/\[COMPANY_NAME\]/g, companyProfile.legalName || '');
  document.getElementById('prev-footer-message').textContent = footerRendered;
}

window.printSinglePagePDF = function () {
  const prevTitle = document.title;
  const typeLabel = currentDoc.type === 'PROPOSAL' ? 'Proposal' : 'Invoice';
  const poPart = (currentDoc.type === 'INVOICE' && currentDoc.poNum) ? ` - PO #${currentDoc.poNum}` : '';
  const projPart = currentDoc.project ? ` - ${currentDoc.project}` : '';
  document.title = `${typeLabel} #${currentDoc.docNum}${poPart}${projPart} - ${companyProfile.shortName}`;
  recordAuditLog('EXPORTED_PDF', `${currentDoc.type} #${currentDoc.docNum}`, document.title);
  window.print();
  setTimeout(() => { document.title = prevTitle; }, 500);
};

window.saveDocumentToHistory = async function (silent = false) {
  syncFormToState();
  if (!currentDoc.uid) {
    currentDoc.uid = 'doc_' + Date.now();
    historyList.unshift(JSON.parse(JSON.stringify(currentDoc)));
    recordAuditLog('CREATED_DOCUMENT', `${currentDoc.type} #${currentDoc.docNum}`, `Total: ${formatUSD(calcDocTotal(currentDoc))}`);
  } else {
    const idx = historyList.findIndex(d => d.uid === currentDoc.uid);
    if (idx >= 0) historyList[idx] = JSON.parse(JSON.stringify(currentDoc));
    else historyList.unshift(JSON.parse(JSON.stringify(currentDoc)));
    recordAuditLog('UPDATED_DOCUMENT', `${currentDoc.type} #${currentDoc.docNum}`, `Total: ${formatUSD(calcDocTotal(currentDoc))}`);
  }
  await saveHistoryDB();
  updateOverdueCounters();
  if (!silent) showToast('Documento salvo no Firebase!', 'success');
};

window.convertProposalToInvoice = function () {
  currentDoc.uid = '';
  currentDoc.type = 'INVOICE';
  currentDoc.docNum = getNextDocNumber('INVOICE');
  currentDoc.date = new Date().toISOString().slice(0, 10);
  currentDoc.status = 'not_sent';
  syncStateToForm();
  document.getElementById('input-doc-po').focus();
  recordAuditLog('CONVERTED_TO_INVOICE', `Invoice #${currentDoc.docNum}`, `Converted from Proposal`);
  showToast(`Convertido para Invoice #${currentDoc.docNum}. Informe o PO #.`, 'info');
};

// ==================== TWO-STEP WEEK PICKER ====================
window.openWeekPickerModal = function (itemIdx = 0) {
  if (!currentDoc.items || currentDoc.items.length === 0) addBlankItem();
  document.getElementById('week-target-item-idx').value = itemIdx;
  const base = currentDoc.date || new Date().toISOString().slice(0, 10);
  document.getElementById('week-reference-date').value = base;
  computeWeekRange(base);
  backToWeekStep1();
  document.getElementById('week-picker-modal').classList.remove('hidden');
};

window.closeWeekPickerModal = function () {
  document.getElementById('week-picker-modal').classList.add('hidden');
};

function computeWeekRange(isoDate) {
  if (!isoDate) return;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const day = dt.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(dt);
  mon.setDate(dt.getDate() + diffToMon);
  const fri = new Date(mon);
  fri.setDate(mon.getDate() + 4);

  const fmt = (obj) => `${String(obj.getMonth() + 1).padStart(2, '0')}/${String(obj.getDate()).padStart(2, '0')}/${obj.getFullYear()}`;
  const startStr = fmt(mon);
  const endStr = fmt(fri);

  document.getElementById('week-confirm-start-display').textContent = startStr;
  document.getElementById('week-confirm-end-display').textContent = endStr;
  document.getElementById('week-prefix-preview').textContent = `Week ${startStr} to ${endStr}:`;
}

window.handleWeekDayPicked = function (val) {
  if (!val) return;
  computeWeekRange(val);
  advanceToWeekConfirmation();
};

window.advanceToWeekConfirmation = function () {
  const val = document.getElementById('week-reference-date').value;
  if (!val) return;
  computeWeekRange(val);
  document.getElementById('week-step-1').classList.add('hidden');
  document.getElementById('week-step-2').classList.remove('hidden');
};

window.backToWeekStep1 = function () {
  document.getElementById('week-step-2').classList.add('hidden');
  document.getElementById('week-step-1').classList.remove('hidden');
};

window.applyWeekPrefixToItem = function () {
  const idx = parseInt(document.getElementById('week-target-item-idx').value, 10) || 0;
  const prefix = document.getElementById('week-prefix-preview').textContent;
  if (!currentDoc.items[idx]) return;
  const existing = currentDoc.items[idx].description || '';
  const cleaned = existing.replace(/^Week\s+\d{1,2}\/\d{1,2}\/\d{2,4}\s+to\s+\d{1,2}\/\d{1,2}\/\d{2,4}\s*:\s*/i, '').trim();
  currentDoc.items[idx].description = cleaned ? `${prefix} ${cleaned}` : `${prefix} General labor, site clean up (interior/exterior), 1 labor`;
  renderItemsEditor();
  renderLivePreview();
  closeWeekPickerModal();
  showToast('Semana aplicada!', 'success');
};

// ==================== SMART EMAIL MODAL ====================
window.openEmailModal = function () {
  emailModalMode = 'single';
  const isProp = currentDoc.type === 'PROPOSAL';
  const isPersonal = currentDoc.clientType === 'personal';
  document.getElementById('btn-swap-oc-cm').classList.toggle('hidden', !isProp || isPersonal);
  document.getElementById('email-modal-include-sig').checked = true;
  toggleEmailSignatureInclusion();

  const cat = isProp ? 'PROPOSAL' : 'INVOICE';
  populateEmailModalTemplateSelector(cat, isPersonal);
  renderSelectedEmailTemplateContent();
  document.getElementById('email-modal').classList.remove('hidden');
};

window.openMultiInvoiceFollowupModal = function () {
  const selectedDocs = historyList.filter(d => selectedHistoryUids.has(d.uid) && d.type === 'INVOICE');
  if (selectedDocs.length === 0) return;
  emailModalMode = 'followup';
  document.getElementById('btn-swap-oc-cm').classList.add('hidden');
  document.getElementById('email-modal-include-sig').checked = true;
  toggleEmailSignatureInclusion();
  populateEmailModalTemplateSelector('FOLLOWUP', false);
  renderSelectedEmailTemplateContent();
  document.getElementById('email-modal').classList.remove('hidden');
};

function populateEmailModalTemplateSelector(category, isPersonal) {
  const sel = document.getElementById('email-modal-template-select');
  const list = emailTemplates.filter(t => t.category === category);
  let chosen = isPersonal
    ? list.find(t => t.name.toLowerCase().includes('residential'))
    : list.find(t => t.isDefault);
  if (!chosen) chosen = list[0] || emailTemplates[0];
  activeEmailModalTemplateId = chosen ? chosen.id : '';
  sel.innerHTML = (list.length > 0 ? list : emailTemplates).map(t => `<option value="${t.id}" ${t.id === activeEmailModalTemplateId ? 'selected' : ''}>${escapeHtml(t.name)}</option>`).join('');
}

window.onSelectEmailModalTemplate = function (id) {
  activeEmailModalTemplateId = id;
  renderSelectedEmailTemplateContent();
};

window.toggleEmailSignatureInclusion = function () {
  const checked = document.getElementById('email-modal-include-sig').checked;
  document.getElementById('email-sig-preview-wrapper').classList.toggle('opacity-40', !checked);
  updateMailtoHref();
};

window.swapProposalRecipient = function () {
  proposalSendToOC = !proposalSendToOC;
  renderSelectedEmailTemplateContent();
};

window.closeEmailModal = function () {
  document.getElementById('email-modal').classList.add('hidden');
};

function renderSelectedEmailTemplateContent() {
  const sig = renderResolvedSignature();
  document.getElementById('email-sig-operator-tag').textContent = currentUser ? currentUser.name : 'Matheus Costa';
  document.getElementById('email-modal-sig-preview').innerHTML = sig.html;

  const tpl = emailTemplates.find(t => t.id === activeEmailModalTemplateId) || emailTemplates[0];
  if (!tpl) return;

  if (emailModalMode === 'followup') {
    const selectedDocs = historyList
      .filter(d => selectedHistoryUids.has(d.uid) && d.type === 'INVOICE')
      .sort((a, b) => String(a.docNum).localeCompare(String(b.docNum)));
    let total = 0;
    const lines = selectedDocs.map(d => {
      const amt = calcDocTotal(d);
      total += amt;
      return `- Invoice #${d.docNum}${d.poNum ? ` | PO #${d.poNum}` : ''}${d.project ? ` (${d.project})` : ''} — Date: ${isoToUSDate(d.date)} — Amount: ${formatUSD(amt)}`;
    }).join('\n');

    const ocEmails = [...new Set(selectedDocs.map(d => d.ocEmail).filter(Boolean))];
    document.getElementById('email-modal-to').value = ocEmails.join(', ');
    document.getElementById('email-modal-cc').value = '';
    document.getElementById('email-modal-subject').value = tpl.subject
      .replace(/\[INVOICES_COUNT\]/g, String(selectedDocs.length))
      .replace(/\[COMPANY_SHORT_NAME\]/g, companyProfile.shortName);
    document.getElementById('email-modal-body').value = tpl.body
      .replace(/\[INVOICES_LIST\]/g, lines)
      .replace(/\[TOTAL\]/g, formatUSD(total));
    updateMailtoHref();
    return;
  }

  const isProp = currentDoc.type === 'PROPOSAL';
  const isPersonal = currentDoc.clientType === 'personal';
  let to = '', cc = '', recipientFirst = 'Team';

  if (isPersonal) {
    to = currentDoc.personalEmail || '';
    recipientFirst = currentDoc.clientName || 'there';
  } else if (isProp) {
    recipientFirst = proposalSendToOC
      ? (currentDoc.ocName ? currentDoc.ocName.split(' ')[0] : 'Team')
      : (currentDoc.cmName ? currentDoc.cmName.split(' ')[0] : 'Team');
    to = proposalSendToOC ? (currentDoc.ocEmail || currentDoc.cmEmail || '') : (currentDoc.cmEmail || '');
    cc = proposalSendToOC ? (currentDoc.cmEmail || '') : (currentDoc.ocEmail || '');
  } else {
    cc = currentDoc.ocEmail || '';
  }

  const vars = {
    '[DOC_NUM]': currentDoc.docNum,
    '[PROJECT_NAME]': currentDoc.project || currentDoc.clientName,
    '[CUSTOMER_NAME]': currentDoc.clientName,
    '[PROJECT_OR_CUSTOMER]': currentDoc.project || currentDoc.clientName,
    '[RECIPIENT_FIRST_NAME]': recipientFirst,
    '[PO_NUMBER]': currentDoc.poNum || '',
    '[DOC_DATE]': isoToUSDate(currentDoc.date),
    '[TOTAL]': formatUSD(calcDocTotal(currentDoc)),
    '[TERMS]': currentDoc.terms || 'Net 15 days',
    '[COMPANY_SHORT_NAME]': companyProfile.shortName
  };

  let sub = tpl.subject;
  let body = tpl.body;
  Object.keys(vars).forEach(k => {
    sub = sub.split(k).join(vars[k]);
    body = body.split(k).join(vars[k]);
  });

  document.getElementById('email-modal-to').value = to;
  document.getElementById('email-modal-cc').value = cc;
  document.getElementById('email-modal-subject').value = sub;
  document.getElementById('email-modal-body').value = body;
  updateMailtoHref();
}

function getComposedEmailText() {
  const body = document.getElementById('email-modal-body').value.trim();
  if (!document.getElementById('email-modal-include-sig').checked) return body;
  return `${body}\n\n${renderResolvedSignature().plainText}`;
}

window.updateMailtoHref = function () {
  const to = encodeURIComponent(document.getElementById('email-modal-to').value.trim());
  const cc = encodeURIComponent(document.getElementById('email-modal-cc').value.trim());
  const sub = encodeURIComponent(document.getElementById('email-modal-subject').value);
  const body = encodeURIComponent(getComposedEmailText());
  document.getElementById('email-modal-mailto').href = `mailto:${to}?subject=${sub}&body=${body}${cc ? `&cc=${cc}` : ''}`;
};

window.markCurrentDocumentAsSent = async function () {
  if (emailModalMode === 'followup') return;
  if (!currentDoc.uid) await saveDocumentToHistory(true);
  currentDoc.status = 'sent';
  const idx = historyList.findIndex(d => d.uid === currentDoc.uid);
  if (idx >= 0) {
    historyList[idx].status = 'sent';
    await saveHistoryDB();
    renderHistoryTable();
  }
  recordAuditLog('SENT_EMAIL', `${currentDoc.type} #${currentDoc.docNum}`, `To: ${document.getElementById('email-modal-to').value}`);
};

window.copyEmailAndAction = async function () {
  const text = `Subject: ${document.getElementById('email-modal-subject').value}\n\n${getComposedEmailText()}`;
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
  await markCurrentDocumentAsSent();
  closeEmailModal();
  showToast('E-mail copiado!', 'success');
};

// ==================== HISTORY & FINANCIAL DASHBOARD ====================
function isInvoiceOverdue(doc) {
  if (doc.type !== 'INVOICE' || doc.status !== 'sent' || !doc.date) return false;
  const [y, m, d] = doc.date.split('-').map(Number);
  const issued = new Date(y, m - 1, d);
  const netMatch = String(doc.terms || '15').match(/\d+/);
  const netDays = netMatch ? parseInt(netMatch[0], 10) : 15;
  const due = new Date(issued);
  due.setDate(issued.getDate() + netDays);
  return new Date() > due;
}

function updateOverdueCounters() {
  let monthBilled = 0, awaiting = 0, overdueAmt = 0, overdueCnt = 0, paidTotal = 0;
  const currentYM = new Date().toISOString().slice(0, 7);

  historyList.forEach(d => {
    if (d.type !== 'INVOICE') return;
    const amt = calcDocTotal(d);
    if (String(d.date).startsWith(currentYM)) monthBilled += amt;
    if (d.status === 'paid') {
      paidTotal += amt;
    } else if (d.status === 'sent') {
      awaiting += amt;
      if (isInvoiceOverdue(d)) {
        overdueAmt += amt;
        overdueCnt++;
      }
    }
  });

  document.getElementById('kpi-month-billed').textContent = formatUSD(monthBilled);
  document.getElementById('kpi-awaiting-pay').textContent = formatUSD(awaiting);
  document.getElementById('kpi-overdue-amount').textContent = formatUSD(overdueAmt);
  document.getElementById('kpi-overdue-count').textContent = `(${overdueCnt})`;
  document.getElementById('kpi-total-paid').textContent = formatUSD(paidTotal);

  const navBadge = document.getElementById('nav-overdue-badge');
  if (navBadge) {
    navBadge.textContent = overdueCnt;
    navBadge.classList.toggle('hidden', overdueCnt === 0);
  }

  const mBadge = document.getElementById('m-overdue-badge');
  if (mBadge) {
    mBadge.textContent = overdueCnt;
    mBadge.classList.toggle('hidden', overdueCnt === 0);
  }

  const byProject = {};
  historyList.filter(d => d.type === 'INVOICE').forEach(d => {
    const key = d.project || d.clientName || 'Outros';
    byProject[key] = (byProject[key] || 0) + calcDocTotal(d);
  });
  const grid = document.getElementById('jobsite-breakdown-grid');
  grid.innerHTML = Object.entries(byProject)
    .sort((a, b) => b[1] - a[1])
    .map(([proj, total]) => `
      <div class="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
        <p class="text-[11px] font-bold text-slate-600 truncate">${escapeHtml(proj)}</p>
        <p class="text-sm font-black text-slate-900 mt-0.5 tabular-nums">${formatUSD(total)}</p>
      </div>
    `).join('');
}

window.setHistoryFilter = function (filter) {
  activeHistoryFilter = filter;
  document.querySelectorAll('.hfilter-btn').forEach(btn => {
    const active = btn.getAttribute('data-hfilter') === filter;
    btn.className = active
      ? 'hfilter-btn px-3 py-1.5 rounded-xl text-xs font-extrabold bg-slate-900 text-white'
      : 'hfilter-btn px-3 py-1.5 rounded-xl text-xs font-extrabold bg-slate-100 text-slate-700';
  });
  renderHistoryTable();
};

window.renderHistoryTable = function () {
  updateOverdueCounters();
  const q = (document.getElementById('history-search-input').value || '').toLowerCase();
  const filtered = historyList.filter(d => {
    if (activeHistoryFilter === 'PROPOSAL' && d.type !== 'PROPOSAL') return false;
    if (activeHistoryFilter === 'INVOICE' && d.type !== 'INVOICE') return false;
    if (activeHistoryFilter === 'OPEN_INV' && !(d.type === 'INVOICE' && d.status !== 'paid')) return false;
    if (activeHistoryFilter === 'OVERDUE' && !isInvoiceOverdue(d)) return false;
    if (activeHistoryFilter === 'PAID' && !(d.type === 'INVOICE' && d.status === 'paid')) return false;
    if (q) {
      const hay = `${d.docNum} ${d.poNum} ${d.clientName} ${d.project} ${d.customerId}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const tbody = document.getElementById('history-table-tbody');
  tbody.innerHTML = filtered.map(d => {
    const overdue = isInvoiceOverdue(d);
    let badge = '<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">Não Enviado</span>';
    if (d.status === 'paid') {
      badge = '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">Pago</span>';
    } else if (overdue) {
      badge = '<span class="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-extrabold">Vencida</span>';
    } else if (d.status === 'sent') {
      badge = '<span class="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-extrabold">Enviado</span>';
    }

    const checked = selectedHistoryUids.has(d.uid) ? 'checked' : '';
    return `
      <tr class="hover:bg-slate-50">
        <td class="py-2.5 px-2">${d.type === 'INVOICE' ? `<input type="checkbox" ${checked} onchange="toggleHistorySelection('${d.uid}', this.checked)" />` : ''}</td>
        <td class="py-2.5 px-2 font-black text-slate-900 tabular-nums">#${escapeHtml(d.docNum)}</td>
        <td class="py-2.5 px-2"><span class="px-2 py-0.5 rounded text-[10px] font-extrabold ${d.type === 'PROPOSAL' ? 'bg-blue-50 text-blue-700' : 'bg-emerald-50 text-emerald-700'}">${d.type}</span></td>
        <td class="py-2.5 px-2">
          <span class="font-bold text-slate-800">${escapeHtml(d.customerId ? `${d.customerId} - ${d.clientName}` : d.clientName)}</span>
          ${d.project ? `<span class="block text-[11px] text-slate-500">${escapeHtml(d.project)}</span>` : ''}
        </td>
        <td class="py-2.5 px-2 font-bold text-slate-700 tabular-nums">${escapeHtml(d.poNum || '—')}</td>
        <td class="py-2.5 px-2 text-slate-600 tabular-nums">${isoToUSDate(d.date)}</td>
        <td class="py-2.5 px-2 text-right font-extrabold text-slate-900 tabular-nums">${formatUSD(calcDocTotal(d))}</td>
        <td class="py-2.5 px-2">${badge}</td>
        <td class="py-2.5 px-2 text-right space-x-1 whitespace-nowrap">
          <button type="button" onclick="loadHistoryDocIntoGenerator('${d.uid}')" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-700">Abrir</button>
          ${d.type === 'INVOICE' && d.status !== 'paid' ? `<button type="button" onclick="markInvoicePaid('${d.uid}')" class="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 font-bold text-emerald-700">Marcar Pago</button>` : ''}
        </td>
      </tr>
    `;
  }).join('');
  updateMultiFollowupButton();
};

window.toggleHistorySelection = function (uid, isChecked) {
  if (isChecked) selectedHistoryUids.add(uid);
  else selectedHistoryUids.delete(uid);
  updateMultiFollowupButton();
};

window.toggleSelectAllVisibleInvoices = function (isChecked) {
  historyList.filter(d => d.type === 'INVOICE').forEach(d => {
    if (isChecked) selectedHistoryUids.add(d.uid);
    else selectedHistoryUids.delete(d.uid);
  });
  renderHistoryTable();
};

window.selectAllOpenInvoices = function () {
  selectedHistoryUids.clear();
  historyList.filter(d => d.type === 'INVOICE' && d.status !== 'paid').forEach(d => selectedHistoryUids.add(d.uid));
  renderHistoryTable();
};

function updateMultiFollowupButton() {
  const btn = document.getElementById('btn-multi-followup');
  const count = selectedHistoryUids.size;
  btn.classList.toggle('hidden', count === 0);
  btn.textContent = `Gerar E-mail de Follow-up (${count})`;
}

window.loadHistoryDocIntoGenerator = function (uid) {
  const found = historyList.find(d => d.uid === uid);
  if (!found) return;
  currentDoc = JSON.parse(JSON.stringify(found));
  if (currentDoc.type === 'PROPOSAL') currentDoc.poNum = '';
  isCustomClientMode = currentDoc.clientUid === '__CUSTOM__';
  switchTab('generator');
  syncStateToForm();
};

window.markInvoicePaid = async function (uid) {
  const idx = historyList.findIndex(d => d.uid === uid);
  if (idx < 0) return;
  historyList[idx].status = 'paid';
  await saveHistoryDB();
  recordAuditLog('MARKED_PAID', `Invoice #${historyList[idx].docNum}`, `Amount: ${formatUSD(calcDocTotal(historyList[idx]))}`);
  renderHistoryTable();
  showToast('Invoice marcada como Paga!', 'success');
};

// ==================== CLIENTS CRUD ====================
window.setClientFormType = function (type) {
  clientFormType = type;
  document.getElementById('btn-ctype-corporate').className = type === 'corporate'
    ? 'py-2 rounded-lg text-xs font-extrabold bg-slate-900 text-white'
    : 'py-2 rounded-lg text-xs font-extrabold text-slate-600';
  document.getElementById('btn-ctype-personal').className = type === 'personal'
    ? 'py-2 rounded-lg text-xs font-extrabold bg-slate-900 text-white'
    : 'py-2 rounded-lg text-xs font-extrabold text-slate-600';
  document.getElementById('cf-corporate-contacts').classList.toggle('hidden', type !== 'corporate');
  document.getElementById('cf-personal-contacts').classList.toggle('hidden', type !== 'personal');
};

window.resetClientForm = function () {
  document.getElementById('client-edit-uid').value = '';
  ['cf-customer-id', 'cf-customer-name', 'cf-project-name', 'cf-address', 'cf-city', 'cf-state', 'cf-zip', 'cf-cm-name', 'cf-cm-email', 'cf-cm-phone', 'cf-oc-name', 'cf-oc-email', 'cf-oc-phone', 'cf-personal-email', 'cf-personal-phone'].forEach(id => {
    document.getElementById(id).value = '';
  });
  setClientFormType('corporate');
};

window.saveClientForm = async function () {
  const editUid = document.getElementById('client-edit-uid').value;
  const name = document.getElementById('cf-customer-name').value.trim();
  if (!name) {
    showToast('Customer Name é obrigatório.', 'error');
    return;
  }
  const obj = {
    uid: editUid || ('cli_' + Date.now()),
    type: clientFormType,
    customerId: document.getElementById('cf-customer-id').value.trim(),
    name,
    project: document.getElementById('cf-project-name').value.trim(),
    address: document.getElementById('cf-address').value.trim(),
    city: document.getElementById('cf-city').value.trim(),
    state: document.getElementById('cf-state').value.trim().toUpperCase(),
    zip: document.getElementById('cf-zip').value.trim(),
    cmName: document.getElementById('cf-cm-name').value.trim(),
    cmEmail: document.getElementById('cf-cm-email').value.trim(),
    cmPhone: document.getElementById('cf-cm-phone').value.trim(),
    ocName: document.getElementById('cf-oc-name').value.trim(),
    ocEmail: document.getElementById('cf-oc-email').value.trim(),
    ocPhone: document.getElementById('cf-oc-phone').value.trim(),
    personalEmail: document.getElementById('cf-personal-email').value.trim(),
    personalPhone: document.getElementById('cf-personal-phone').value.trim()
  };

  if (editUid) {
    const idx = clients.findIndex(c => c.uid === editUid);
    if (idx >= 0) clients[idx] = obj;
  } else {
    clients.push(obj);
  }
  await saveClientsDB();
  populateGeneratorDropdowns();
  renderClientsTable();
  resetClientForm();
  recordAuditLog('SAVED_CLIENT', `${obj.customerId} - ${obj.name}`, obj.project || '');
  showToast('Cliente salvo!', 'success');
};

window.editClientRow = function (uid) {
  const c = clients.find(x => x.uid === uid);
  if (!c) return;
  document.getElementById('client-edit-uid').value = c.uid;
  setClientFormType(c.type || 'corporate');
  document.getElementById('cf-customer-id').value = c.customerId || '';
  document.getElementById('cf-customer-name').value = c.name || '';
  document.getElementById('cf-project-name').value = c.project || '';
  document.getElementById('cf-address').value = c.address || '';
  document.getElementById('cf-city').value = c.city || '';
  document.getElementById('cf-state').value = c.state || '';
  document.getElementById('cf-zip').value = c.zip || '';
  document.getElementById('cf-cm-name').value = c.cmName || '';
  document.getElementById('cf-cm-email').value = c.cmEmail || '';
  document.getElementById('cf-cm-phone').value = c.cmPhone || '';
  document.getElementById('cf-oc-name').value = c.ocName || '';
  document.getElementById('cf-oc-email').value = c.ocEmail || '';
  document.getElementById('cf-oc-phone').value = c.ocPhone || '';
  document.getElementById('cf-personal-email').value = c.personalEmail || '';
  document.getElementById('cf-personal-phone').value = c.personalPhone || '';
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.deleteClientRow = async function (uid) {
  clients = clients.filter(c => c.uid !== uid);
  await saveClientsDB();
  populateGeneratorDropdowns();
  renderClientsTable();
};

window.renderClientsTable = function () {
  const q = (document.getElementById('clients-search-input').value || '').toLowerCase();
  const filtered = clients.filter(c => `${c.customerId} ${c.name} ${c.project} ${c.city}`.toLowerCase().includes(q));
  const container = document.getElementById('clients-list-container');
  container.innerHTML = filtered.map(c => `
    <div class="p-3.5 rounded-xl border border-slate-200 flex items-start justify-between gap-3 text-xs">
      <div class="space-y-0.5 min-w-0">
        <p class="font-extrabold text-slate-900 break-words">${escapeHtml(c.customerId ? `[${c.customerId}] ${c.name}` : c.name)}</p>
        ${c.project ? `<p class="font-semibold text-slate-700">${escapeHtml(c.project)}</p>` : ''}
        <p class="text-[11px] text-slate-500">${escapeHtml(`${c.address}, ${c.city}, ${c.state} ${c.zip}`)}</p>
        <p class="text-[11px] text-slate-500 pt-1">
          ${c.type === 'personal'
            ? `Email: ${escapeHtml(c.personalEmail || '—')}`
            : `CM: ${escapeHtml(c.cmName || '—')} | OC: ${escapeHtml(c.ocName || '—')}`}
        </p>
      </div>
      <div class="flex items-center gap-1 shrink-0">
        <button type="button" onclick="editClientRow('${c.uid}')" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-700">Editar</button>
        <button type="button" onclick="deleteClientRow('${c.uid}')" class="px-2.5 py-1.5 rounded-lg text-red-600 hover:bg-red-50 font-bold">✕</button>
      </div>
    </div>
  `).join('');
};

// ==================== SERVICES CRUD ====================
window.resetServiceForm = function () {
  document.getElementById('srv-edit-id').value = '';
  document.getElementById('srv-code').value = '';
  document.getElementById('srv-name').value = '';
  document.getElementById('srv-desc').value = '';
  document.getElementById('srv-qty').value = '40';
  document.getElementById('srv-price').value = '50';
};

window.saveServiceForm = async function () {
  const editId = document.getElementById('srv-edit-id').value;
  const code = document.getElementById('srv-code').value.trim();
  const name = document.getElementById('srv-name').value.trim();
  const description = document.getElementById('srv-desc').value.trim();
  const qty = parseFloat(document.getElementById('srv-qty').value) || 1;
  const unitPrice = parseFloat(document.getElementById('srv-price').value) || 0;

  if (!code || !name || !description) {
    showToast('Preencha Código, Nome e Descrição.', 'error');
    return;
  }
  const obj = { id: editId || ('srv_' + Date.now()), code, name, description, qty, unitPrice };
  if (editId) {
    const idx = services.findIndex(s => s.id === editId);
    if (idx >= 0) services[idx] = obj;
  } else {
    services.push(obj);
  }
  await saveServicesDB();
  populateGeneratorDropdowns();
  renderServicesTable();
  resetServiceForm();
  showToast('Serviço salvo!', 'success');
};

window.editServiceRow = function (id) {
  const s = services.find(x => x.id === id);
  if (!s) return;
  document.getElementById('srv-edit-id').value = s.id;
  document.getElementById('srv-code').value = s.code;
  document.getElementById('srv-name').value = s.name;
  document.getElementById('srv-desc').value = s.description;
  document.getElementById('srv-qty').value = s.qty;
  document.getElementById('srv-price').value = s.unitPrice;
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.deleteServiceRow = async function (id) {
  services = services.filter(s => s.id !== id);
  await saveServicesDB();
  populateGeneratorDropdowns();
  renderServicesTable();
};

function renderServicesTable() {
  document.getElementById('services-list-container').innerHTML = services.map(s => `
    <div class="p-3.5 rounded-xl border border-slate-200 flex items-start justify-between gap-3 text-xs">
      <div class="min-w-0">
        <span class="px-2 py-0.5 rounded bg-slate-100 font-extrabold text-slate-700">${escapeHtml(s.code)}</span>
        <span class="font-extrabold text-slate-900 ml-1">${escapeHtml(s.name)}</span>
        <p class="text-[11px] text-slate-500 mt-1">${escapeHtml(s.description)}</p>
        <p class="text-[11px] font-bold text-emerald-700 mt-1">Qty: ${s.qty} × ${formatUSD(s.unitPrice)} = ${formatUSD(s.qty * s.unitPrice)}</p>
      </div>
      <div class="flex items-center gap-1 shrink-0">
        <button type="button" onclick="editServiceRow('${s.id}')" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-700">Editar</button>
        <button type="button" onclick="deleteServiceRow('${s.id}')" class="px-2.5 py-1.5 rounded-lg text-red-600 hover:bg-red-50 font-bold">✕</button>
      </div>
    </div>
  `).join('');
}

// ==================== OPERATORS & AUDIT LOGS ====================
window.resetOperatorForm = function () {
  document.getElementById('op-edit-id').value = '';
  document.getElementById('op-form-name').value = '';
  document.getElementById('op-form-role').value = '';
  document.getElementById('op-form-email').value = '';
  document.getElementById('op-form-cell').value = '';
  document.getElementById('op-form-active').value = 'true';
  document.getElementById('op-form-admin').value = 'false';
};

window.saveOperatorForm = async function () {
  if (!currentUser || !currentUser.isAdmin) return;
  const editId = document.getElementById('op-edit-id').value;
  const name = document.getElementById('op-form-name').value.trim();
  const role = document.getElementById('op-form-role').value.trim();
  const email = document.getElementById('op-form-email').value.trim();
  const cell = document.getElementById('op-form-cell').value.trim();
  const active = document.getElementById('op-form-active').value === 'true';
  const isAdmin = document.getElementById('op-form-admin').value === 'true';

  if (!name || !role || !isValidEmail(email)) {
    showToast('Verifique Nome, Cargo e E-mail Google.', 'error');
    return;
  }

  if (editId) {
    const idx = operators.findIndex(o => o.id === editId);
    if (idx >= 0) {
      operators[idx] = { ...operators[idx], name, role, email, cell, active, isAdmin };
    }
  } else {
    operators.push({ id: 'op_' + Date.now(), name, role, email, cell, active, isAdmin });
  }
  await saveOperatorsDB();
  renderOperatorsTable();
  resetOperatorForm();
  recordAuditLog('SAVED_OPERATOR', name, `Email: ${email}, Active: ${active}, Admin: ${isAdmin}`);
  showToast('Usuário salvo!', 'success');
};

window.editOperatorRow = function (id) {
  const op = operators.find(o => o.id === id);
  if (!op) return;
  document.getElementById('op-edit-id').value = op.id;
  document.getElementById('op-form-name').value = op.name || '';
  document.getElementById('op-form-role').value = op.role || '';
  document.getElementById('op-form-email').value = op.email || '';
  document.getElementById('op-form-cell').value = op.cell || '';
  document.getElementById('op-form-active').value = op.active !== false ? 'true' : 'false';
  document.getElementById('op-form-admin').value = op.isAdmin ? 'true' : 'false';
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.deleteOperatorRow = async function (id) {
  if (operators.length <= 1 || (currentUser && currentUser.id === id)) {
    showToast('Não é possível excluir o usuário logado.', 'error');
    return;
  }
  operators = operators.filter(o => o.id !== id);
  await saveOperatorsDB();
  renderOperatorsTable();
};

function renderOperatorsTable() {
  document.getElementById('operators-list-container').innerHTML = operators.map(op => {
    const isActive = op.active !== false;
    return `
    <div class="p-3.5 rounded-xl border ${isActive ? 'border-slate-200' : 'border-amber-300 bg-amber-50/40'} flex items-center justify-between gap-3 text-xs">
      <div class="min-w-0">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="font-extrabold text-slate-900">${escapeHtml(op.name)}</span>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${isActive ? 'bg-blue-100 text-blue-800' : 'bg-amber-200 text-amber-900'}">${isActive ? 'Ativo' : 'Pendente'}</span>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${op.isAdmin ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}">${op.isAdmin ? 'Admin' : 'Padrão'}</span>
        </div>
        <p class="text-[11px] text-slate-500 mt-0.5 break-all">${escapeHtml(op.role)} • <strong>${escapeHtml(op.email)}</strong> ${op.cell ? `• ${escapeHtml(op.cell)}` : ''}</p>
      </div>
      <div class="flex items-center gap-1 shrink-0">
        <button type="button" onclick="editOperatorRow('${op.id}')" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-700">Editar</button>
        <button type="button" onclick="deleteOperatorRow('${op.id}')" class="px-2.5 py-1.5 rounded-lg text-red-600 hover:bg-red-50 font-bold">✕</button>
      </div>
    </div>
  `;
  }).join('');
}

window.renderAuditLogsTable = function () {
  const q = (document.getElementById('logs-search-input').value || '').toLowerCase();
  const filtered = auditLogs.filter(l => `${l.operatorName} ${l.action} ${l.target} ${l.details}`.toLowerCase().includes(q));
  document.getElementById('logs-table-tbody').innerHTML = filtered.map(l => `
    <tr>
      <td class="py-2 px-2 text-slate-500 tabular-nums whitespace-nowrap">${escapeHtml(l.timestamp)}</td>
      <td class="py-2 px-2 font-bold text-slate-800">${escapeHtml(l.operatorName)}</td>
      <td class="py-2 px-2"><span class="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-extrabold text-slate-700">${escapeHtml(l.action)}</span></td>
      <td class="py-2 px-2 font-bold text-slate-900">${escapeHtml(l.target)}</td>
      <td class="py-2 px-2 text-slate-500">${escapeHtml(l.details)}</td>
    </tr>
  `).join('');
};

window.exportAuditLogsCSV = function () {
  const rows = [['Timestamp', 'Operator', 'Action', 'Target', 'Details'], ...auditLogs.map(l => [l.timestamp, l.operatorName, l.action, l.target, l.details])];
  const csv = rows.map(r => r.map(v => `"${String(v || '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `wma-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
};

// ==================== BACKUP JSON & BULK IMPORT ====================
window.exportBackupJSON = function () {
  const payload = { companyProfile, operators, emailTemplates, clients, services, historyList, timesheetEntries, auditLogs };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `wma-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
};

window.importBackupJSON = function (e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const data = JSON.parse(reader.result);
      if (data.companyProfile) { companyProfile = data.companyProfile; localStorage.setItem(STORAGE_KEYS.COMPANY, JSON.stringify(companyProfile)); }
      if (Array.isArray(data.operators)) { operators = data.operators; await saveOperatorsDB(); }
      if (Array.isArray(data.emailTemplates)) { emailTemplates = data.emailTemplates; await saveTemplatesDB(); }
      if (Array.isArray(data.clients)) { clients = data.clients; await saveClientsDB(); }
      if (Array.isArray(data.services)) { services = data.services; await saveServicesDB(); }
      if (Array.isArray(data.historyList)) { historyList = data.historyList; await saveHistoryDB(); }
      if (Array.isArray(data.timesheetEntries)) { timesheetEntries = data.timesheetEntries; localStorage.setItem(STORAGE_KEYS.TIMESHEET, JSON.stringify(timesheetEntries)); }
      await pushToFirebaseCloud(false);
      applyCompanyBrandingToUI();
      syncStateToForm();
      renderHistoryTable();
      showToast('Backup restaurado com sucesso!', 'success');
    } catch (err) {
      showToast('Arquivo JSON inválido.', 'error');
    }
  };
  reader.readAsText(file);
};

window.openBulkImportModal = function () {
  document.getElementById('bulk-import-textarea').value = '';
  document.getElementById('bulk-import-modal').classList.remove('hidden');
};

window.closeBulkImportModal = function () {
  document.getElementById('bulk-import-modal').classList.add('hidden');
};

window.processBulkSpreadsheetImport = async function () {
  const raw = document.getElementById('bulk-import-textarea').value.trim();
  const target = document.getElementById('bulk-import-target').value;
  if (!raw) return;
  const lines = raw.split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return;

  let imported = 0;
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split('\t');
    if (target === 'CLIENTS' && cols.length >= 2) {
      const [customerId, name, project, address, city, state, zip, email] = cols.map(c => c.trim());
      clients.push({
        uid: 'cli_imp_' + Date.now() + '_' + i,
        type: email ? 'personal' : 'corporate',
        customerId: customerId || '',
        name: name || '',
        project: project || '',
        address: address || '',
        city: city || '',
        state: state || '',
        zip: zip || '',
        cmName: '', cmEmail: '', cmPhone: '', ocName: '', ocEmail: '', ocPhone: '',
        personalEmail: email || '', personalPhone: ''
      });
      imported++;
    }
  }
  await saveClientsDB();
  populateGeneratorDropdowns();
  renderClientsTable();
  closeBulkImportModal();
  showToast(`${imported} registro(s) importado(s)!`, 'success');
};

// ==================== BOOTSTRAP ====================
window.addEventListener('DOMContentLoaded', () => {
  loadAllLocalCache();
  applyCompanyBrandingToUI();
  syncStateToForm();
  updateOverdueCounters();
  initGoogleSignInButton();
  if (window.lucide) lucide.createIcons();
});
