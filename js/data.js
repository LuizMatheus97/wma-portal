export const DEFAULT_COMPANY_LOGO_DATA_URL = 'data:image/svg+xml;utf8,' + encodeURIComponent(`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300" width="300" height="300">
    <circle cx="150" cy="150" r="144" fill="#ffffff" stroke="#f97316" stroke-width="10"/>
    <circle cx="150" cy="150" r="133" fill="none" stroke="#111827" stroke-width="2.5"/>
    <path d="M72 102 L145 48 L218 102" fill="none" stroke="#111827" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="92" y="64" width="14" height="24" fill="#111827"/>
    <rect x="136" y="76" width="18" height="18" fill="#111827"/>
    <line x1="145" y1="76" x2="145" y2="94" stroke="#ffffff" stroke-width="2"/>
    <line x1="136" y1="85" x2="154" y2="85" stroke="#ffffff" stroke-width="2"/>
    <path d="M188 78 C188 64 216 64 216 78 Z" fill="#f97316"/>
    <rect x="183" y="77" width="38" height="4" rx="2" fill="#f97316"/>
    <circle cx="202" cy="91" r="10" fill="#111827"/>
    <path d="M184 114 C184 103 220 103 220 114 Z" fill="#111827"/>
    <text x="115" y="148" text-anchor="middle" font-family="Arial Black, Inter, sans-serif" font-weight="900" font-size="44" fill="#111827" letter-spacing="-1">WMA</text>
    <text x="150" y="182" text-anchor="middle" font-family="Arial Black, Inter, sans-serif" font-weight="900" font-size="25" fill="#f97316" letter-spacing="0.5">SERVICES AND</text>
    <text x="150" y="210" text-anchor="middle" font-family="Arial Black, Inter, sans-serif" font-weight="900" font-size="24" fill="#111827" letter-spacing="0.4">HOME SOLUTIONS</text>
    <path d="M55 219 L245 219 L220 232 L80 232 Z" fill="#f97316"/>
    <text x="150" y="248" text-anchor="middle" font-family="Arial Black, Inter, sans-serif" font-weight="900" font-size="21" fill="#f97316">LLC</text>
    <path d="M95 270 L108 258 L121 270 V280 H95 Z M126 270 L139 258 L152 270 V280 H126 Z M157 270 L170 258 L183 270 V280 H157 Z M188 270 L201 258 L214 270 V280 H188 Z" fill="#f97316"/>
  </svg>
`);

export const DEFAULT_COMPANY_PROFILE = {
  legalName: 'WMA Services And Home Solutions LLC',
  shortName: 'WMA Home Solutions',
  address: '10 Park Av. - Apt. 1',
  city: 'Danbury',
  state: 'CT',
  zip: '06810',
  phone: '(475) 313-8552',
  email: 'wma.serviceshome@gmail.com',
  website: 'www.wmahomesolutions.com',
  defaultTerms: 'Net 15 days',
  footerTemplate: 'Questions regarding this [DOC_TYPE]? Contact [COMPANY_EMAIL] | [COMPANY_PHONE]',
  signatureTemplate: 'Thank you,\n\n<strong>[OPERATOR_NAME]</strong>\n[OPERATOR_ROLE] | [COMPANY_NAME]\nCell: [OPERATOR_CELL]\n[COMPANY_WEBSITE]',
  logoDataUrl: DEFAULT_COMPANY_LOGO_DATA_URL
};

export const ROOT_ADMIN_EMAILS = [
  'wma.serviceshome@gmail.com',
  'mcosta@wmahomesolutions.com',
  'lmmccosta@gmail.com'
];

export const DEFAULT_OPERATORS = [
  {
    id: 'op_matheus',
    name: 'Matheus Costa',
    role: 'Operations Manager',
    email: 'lmmccosta@gmail.com',
    cell: '(475) 370-2481',
    active: true,
    isAdmin: true
  },
  {
    id: 'op_william',
    name: 'William Costa',
    role: 'Owner',
    email: 'wma.serviceshome@gmail.com',
    cell: '(475) 313-8552',
    active: true,
    isAdmin: true
  }
];

export const DEFAULT_EMAIL_TEMPLATES = [
  {
    id: 'tpl_proposal_corp',
    name: 'Proposal - Corporate / Toll Brothers (OC + CM)',
    category: 'PROPOSAL',
    isDefault: true,
    subject: 'Proposal #[DOC_NUM] - [PROJECT_NAME] - [COMPANY_SHORT_NAME]',
    body: 'Hi [RECIPIENT_FIRST_NAME],\n\nPlease find attached our detailed Proposal #[DOC_NUM] for [PROJECT_NAME].\n\nProject: [PROJECT_NAME]\nProposal Date: [DOC_DATE]\nTotal Amount: [TOTAL]\nPayment Terms: [TERMS]\n\nPlease review the numbers and let me know if everything aligns with your scope or if any adjustments are needed. We look forward to getting this scheduled with our crew.'
  },
  {
    id: 'tpl_proposal_res',
    name: 'Proposal - Residential / Homeowner',
    category: 'PROPOSAL',
    isDefault: false,
    subject: 'Proposal #[DOC_NUM] - [PROJECT_OR_CUSTOMER] - [COMPANY_SHORT_NAME]',
    body: 'Hi [CUSTOMER_NAME],\n\nThank you for the opportunity to quote on your project. Please find attached our detailed Proposal #[DOC_NUM].\n\nProposal Date: [DOC_DATE]\nTotal Amount: [TOTAL]\nPayment Terms: [TERMS]\n\nPlease review the attached proposal and let me know if everything looks good or if you have any questions.'
  },
  {
    id: 'tpl_invoice_corp',
    name: 'Invoice - Corporate / Accounts Payable (with PO #)',
    category: 'INVOICE',
    isDefault: true,
    subject: 'Invoice #[DOC_NUM] - PO #[PO_NUMBER] - [PROJECT_NAME] - [COMPANY_SHORT_NAME]',
    body: 'Hi Accounts Payable Team,\n\nPlease find attached Invoice #[DOC_NUM] regarding Purchase Order #[PO_NUMBER] for completed work at [PROJECT_NAME].\n\nPurchase Order #: #[PO_NUMBER]\nProject: [PROJECT_NAME]\nInvoice Date: [DOC_DATE]\nTotal Amount: [TOTAL]\nPayment Terms: [TERMS]\n\nPlease let us know if any additional documentation or lien waivers are needed to process this payment.'
  },
  {
    id: 'tpl_invoice_res',
    name: 'Invoice - Residential / Direct Client',
    category: 'INVOICE',
    isDefault: false,
    subject: 'Invoice #[DOC_NUM] - [PROJECT_OR_CUSTOMER] - [COMPANY_SHORT_NAME]',
    body: 'Hi [CUSTOMER_NAME],\n\nPlease find attached Invoice #[DOC_NUM] for the completed work.\n\nInvoice Date: [DOC_DATE]\nTotal Amount: [TOTAL]\nPayment Terms: [TERMS]\n\nPlease let me know if you have any questions regarding this invoice.'
  },
  {
    id: 'tpl_followup_std',
    name: 'Follow-up - Open / Past-Due Invoices Schedule',
    category: 'FOLLOWUP',
    isDefault: true,
    subject: 'Follow-up: Payment Schedule ([INVOICES_COUNT] Open Invoices) - [COMPANY_SHORT_NAME]',
    body: 'Hi Accounts Payable Team,\n\nI hope you are having a great week.\n\nI am following up on the open invoice(s) listed below to confirm whether they have been scheduled for payment and if there is an estimated disbursement date:\n\n[INVOICES_LIST]\n\nTotal Outstanding Amount: [TOTAL]\n\nPlease let us know if any additional documentation or details are needed on our end to process these payments.'
  }
];

export const DEFAULT_CLIENTS = [
  {
    uid: 'cli_9476',
    type: 'corporate',
    customerId: '9476',
    name: 'Toll Brothers Inc',
    project: 'Regency at Kensico Ridge',
    address: '1 Long View Rd',
    city: 'Mount Pleasant',
    state: 'NY',
    zip: '10595',
    cmName: 'Kyle Keefer',
    cmEmail: 'kkeefer@tollbrothers.com',
    cmPhone: '(845) 741-4277',
    ocName: 'Patricia Damore',
    ocEmail: 'pdamore@tollbrothers.com',
    ocPhone: '',
    personalEmail: '',
    personalPhone: ''
  },
  {
    uid: 'cli_9477',
    type: 'corporate',
    customerId: '9477',
    name: 'Toll Brothers Inc',
    project: 'Enclave at Armonk',
    address: '113 King St',
    city: 'Armonk',
    state: 'NY',
    zip: '10504',
    cmName: 'Tyler',
    cmEmail: '',
    cmPhone: '',
    ocName: 'Kate Todaro',
    ocEmail: 'ktodaro@tollbrothers.com',
    ocPhone: '(203) 616-4953',
    personalEmail: '',
    personalPhone: ''
  },
  {
    uid: 'cli_9248',
    type: 'corporate',
    customerId: '9248',
    name: 'Toll Brothers Inc',
    project: 'Fortune Ridge at Brewster',
    address: '5 Stableview Ln',
    city: 'Southeast',
    state: 'NY',
    zip: '10509',
    cmName: 'Timothy Pahlck',
    cmEmail: '',
    cmPhone: '',
    ocName: 'Kate Todaro',
    ocEmail: 'ktodaro@tollbrothers.com',
    ocPhone: '(203) 616-4953',
    personalEmail: '',
    personalPhone: ''
  },
  {
    uid: 'cli_8640',
    type: 'corporate',
    customerId: '8640',
    name: 'Toll Brothers Inc',
    project: 'Townhomes at Van Wyck Mews',
    address: '5100 Teabarry Ln',
    city: 'Fishkill',
    state: 'NY',
    zip: '12524',
    cmName: 'Kyle Keefer',
    cmEmail: 'kkeefer@tollbrothers.com',
    cmPhone: '(845) 741-4277',
    ocName: 'Kate Todaro',
    ocEmail: 'ktodaro@tollbrothers.com',
    ocPhone: '(203) 616-4953',
    personalEmail: '',
    personalPhone: ''
  },
  {
    uid: 'cli_8423',
    type: 'corporate',
    customerId: '8423',
    name: 'Toll Brothers Inc',
    project: 'Regency at Woodbridge',
    address: '10 Hillcrest Dr',
    city: 'Woodbridge',
    state: 'CT',
    zip: '06525',
    cmName: '', cmEmail: '', cmPhone: '', ocName: '', ocEmail: '', ocPhone: '',
    personalEmail: '', personalPhone: ''
  },
  {
    uid: 'cli_3825',
    type: 'corporate',
    customerId: '3825',
    name: 'Toll Brothers Inc',
    project: 'Rivington Meadows',
    address: '5 Reserve Rd',
    city: 'Danbury',
    state: 'CT',
    zip: '06810',
    cmName: '', cmEmail: '', cmPhone: '', ocName: '', ocEmail: '', ocPhone: '',
    personalEmail: '', personalPhone: ''
  },
  {
    uid: 'cli_9018',
    type: 'corporate',
    customerId: '9018',
    name: 'Toll Brothers Inc',
    project: 'Regency at Rivington',
    address: '5 Reserve Rd',
    city: 'Danbury',
    state: 'CT',
    zip: '06810',
    cmName: '', cmEmail: '', cmPhone: '', ocName: '', ocEmail: '', ocPhone: '',
    personalEmail: '', personalPhone: ''
  },
  {
    uid: 'cli_0001',
    type: 'personal',
    customerId: '0001',
    name: 'Luiz Matheus',
    project: 'Teste de envio de email',
    address: '24 Harrison St',
    city: 'Danbury',
    state: 'CT',
    zip: '06810',
    cmName: '', cmEmail: '', cmPhone: '', ocName: '', ocEmail: '', ocPhone: '',
    personalEmail: 'lmmccosta@gmail.com',
    personalPhone: '(475) 370-2481'
  }
];

export const DEFAULT_SERVICES = [
  {
    id: 'srv_gl1',
    code: 'GL-1',
    name: 'General Labor (1 Labor - 40h)',
    description: 'Week 12/14/2026 to 12/18/2026: General labor, site clean up (interior/exterior), 1 labor',
    qty: 40,
    unitPrice: 50.00
  },
  {
    id: 'srv_gl2',
    code: 'GL-2',
    name: 'General Labor (2 Labors - 80h)',
    description: 'Week 12/14/2026 to 12/18/2026: General labor, site clean up (interior/exterior), 2 labors',
    qty: 80,
    unitPrice: 50.00
  },
  {
    id: 'srv_pnt',
    code: 'PNT-INT',
    name: 'Interior Painting Package',
    description: 'Interior painting, surface preparation, 2 coats premium latex & trim touch-ups',
    qty: 1,
    unitPrice: 1200.00
  }
];

export const I18N = {
  pt: {
    login_subtitle: 'Acesso Restrito • Gerador de Proposals & Invoices',
    login_google_btn: 'Entrar com o Google',
    nav_generator: 'Gerador',
    nav_history: 'Histórico',
    nav_registers: 'Cadastros',
    nav_clients: 'Clientes & Projetos',
    nav_services: 'Serviços Padrão',
    nav_admin: 'Administração',
    nav_company: 'Dados da Empresa',
    nav_logs: 'Logs de Auditoria',
    nav_operators: 'Operadores & Permissões',
    lbl_language: 'Idioma',
    menu_my_profile: 'Meu Perfil',
    menu_import_sheets: 'Importar Planilha / CSV',
    menu_export_json: 'Exportar Backup JSON',
    menu_import_json: 'Restaurar Backup JSON',
    menu_logout: 'Sair da Conta Google',
    btn_new_doc: '+ Novo',
    lbl_date: 'Data (MM/DD/YYYY)',
    sec_client_project: 'Cliente & Projeto',
    link_manage_clients: '+ Gerenciar Clientes',
    btn_edit: 'Editar',
    sec_items_services: 'Itens & Serviços',
    link_manage_services: '+ Gerenciar Serviços',
    opt_add_preset: '+ Inserir Serviço Padrão...',
    btn_insert_week: 'Inserir Semana',
    btn_add_line: '+ Adicionar Linha Manual',
    lbl_notes_opt: 'Observações / Notas (Opcional)',
    btn_save_history: 'Salvar no Histórico',
    btn_print_pdf: 'Imprimir / Salvar PDF',
    btn_generate_email: 'Gerar E-mail Pronto',
    btn_convert_invoice: 'Converter em Invoice',
    kpi_billed_month: 'Faturado no Mês (Invoices)',
    kpi_awaiting: 'Aguardando Pagamento',
    kpi_overdue: 'Faturas Vencidas (Past-Due)',
    kpi_paid_total: 'Total Recebido (Pago)',
    jobsite_breakdown_title: 'Faturamento por Obra / Projeto (Invoices)'
  },
  en: {
    login_subtitle: 'Restricted Access • Proposal & Invoice Generator',
    login_google_btn: 'Sign in with Google',
    nav_generator: 'Generator',
    nav_history: 'History',
    nav_registers: 'Registers',
    nav_clients: 'Clients & Projects',
    nav_services: 'Standard Services',
    nav_admin: 'Administration',
    nav_company: 'Company Settings',
    nav_logs: 'Audit Logs',
    nav_operators: 'Operators & Permissions',
    lbl_language: 'Language',
    menu_my_profile: 'My Profile',
    menu_import_sheets: 'Import Spreadsheet / CSV',
    menu_export_json: 'Export JSON Backup',
    menu_import_json: 'Restore JSON Backup',
    menu_logout: 'Sign Out of Google',
    btn_new_doc: '+ New',
    lbl_date: 'Date (MM/DD/YYYY)',
    sec_client_project: 'Client & Project',
    link_manage_clients: '+ Manage Clients',
    btn_edit: 'Edit',
    sec_items_services: 'Items & Services',
    link_manage_services: '+ Manage Services',
    opt_add_preset: '+ Add Standard Service...',
    btn_insert_week: 'Insert Week',
    btn_add_line: '+ Add Manual Line',
    lbl_notes_opt: 'Notes / Observations (Optional)',
    btn_save_history: 'Save to History',
    btn_print_pdf: 'Print / Save PDF',
    btn_generate_email: 'Generate Ready Email',
    btn_convert_invoice: 'Convert to Invoice',
    kpi_billed_month: 'Billed This Month (Invoices)',
    kpi_awaiting: 'Awaiting Payment',
    kpi_overdue: 'Past-Due Invoices',
    kpi_paid_total: 'Total Collected (Paid)',
    jobsite_breakdown_title: 'Revenue Breakdown by Jobsite (Invoices)'
  }
};

export function buildImportedSeedHistory() {
  const rawProposals = [
    ['010','8640','2026-07-27',1200,'sent'],
    ['011','8640','2026-08-03',1200,'sent'],
    ['012','8640','2026-08-03',800,'sent'],
    ['013','8640','2026-08-04',800,'sent'],
    ['015','8640','2026-08-25',1200,'sent'],
    ['016','8640','2026-08-25',800,'sent'],
    ['017','8640','2026-08-28',800,'sent'],
    ['018','8640','2026-08-28',800,'sent'],
    ['019','8640','2026-08-28',800,'sent'],
    ['020','8640','2026-08-28',800,'sent'],
    ['021','8640','2026-08-31',800,'sent'],
    ['022','9477','2026-08-31',2400,'sent'],
    ['023','9477','2026-09-04',3600,'sent'],
    ['024','9477','2026-09-11',4000,'sent'],
    ['025','9248','2026-09-11',1600,'sent'],
    ['026','3825','2026-09-11',400,'sent'],
    ['027','9018','2026-09-11',400,'sent'],
    ['028','9248','2026-09-18',1600,'sent'],
    ['029','9477','2026-09-18',4400,'sent'],
    ['030','9477','2026-09-25',4000,'sent'],
    ['031','9248','2026-09-25',400,'sent'],
    ['032','9477','2026-10-02',4000,'sent'],
    ['033','9477','2026-10-09',4000,'sent'],
    ['034','9248','2026-10-09',400,'sent'],
    ['035','9477','2026-10-16',4000,'sent'],
    ['036','9477','2026-10-23',4000,'sent'],
    ['037','9477','2026-10-30',4000,'sent'],
    ['038','9477','2026-11-06',4000,'sent'],
    ['039','9477','2026-11-14',4000,'sent'],
    ['041','9477','2026-11-20',4000,'sent'],
    ['041','9477','2026-11-23',3200,'sent'],
    ['042','9477','2026-11-30',2000,'sent'],
    ['043','9248','2026-11-30',1000,'sent'],
    ['044','9476','2026-11-30',1000,'sent'],
    ['045','9477','2026-12-04',2400,'sent'],
    ['046','9476','2026-12-04',1000,'sent'],
    ['047','9248','2026-12-04',1000,'sent'],
    ['048','9248','2026-12-11',2000,'sent'],
    ['049','9476','2026-12-11',2400,'sent'],
    ['050','9477','2026-12-11',2400,'sent']
  ];

  const rawInvoices = [
    ['Labor','002','9248','2026-07-13','3407812',2300,'paid'],
    ['Warranty','003','8640','2026-07-14','4023851',640,'paid'],
    ['Labor','004','9248','2026-07-18','3407850',3450,'paid'],
    ['Labor','005','8640','2026-07-21','3407858',960,'paid'],
    ['Labor','006','8640','2026-07-21','3407859',960,'paid'],
    ['Labor','007','8640','2026-07-21','3407860',320,'paid'],
    ['Labor','008','9248','2026-07-26','3407892',1800,'paid'],
    ['Warranty','009','8640','2026-07-27','4001543',360,'paid'],
    ['Labor','010','8640','2026-08-14','46087',1200,'paid'],
    ['Labor','011','8640','2026-08-14','46086',1200,'paid'],
    ['Warranty','012','8640','2026-08-06','4095960',800,'paid'],
    ['Warranty','013','8640','2026-08-06','4099517',800,'paid'],
    ['Labor','014','9248','2026-08-10','45468',800,'paid'],
    ['Labor','015','8640','2026-08-27','46975',1200,'paid'],
    ['Labor','017','8640','2026-09-03','47507',800,'paid'],
    ['Labor','018','8640','2026-09-03','47509',800,'paid'],
    ['Labor','019','8640','2026-09-03','47510',800,'paid'],
    ['Labor','020','8640','2026-09-03','47511',800,'paid'],
    ['Labor','022','9477','2026-09-12','48138',2400,'paid'],
    ['Labor','024','9477','2026-09-15','48280',4000,'paid'],
    ['Labor','025','9248','2026-09-15','48279',1600,'paid'],
    ['Labor','026','3825','2026-09-16','48367',400,'paid'],
    ['Labor','027','9018','2026-09-16','48473',400,'paid'],
    ['Labor','028','9248','2026-09-21','48749',1600,'paid'],
    ['Labor','029','9477','2026-09-21','48737',4400,'paid'],
    ['Labor','030','9477','2026-09-28','49396',4000,'paid'],
    ['Labor','031','9248','2026-10-07','49959',400,'paid'],
    ['Labor','032','9477','2026-10-07','49958',4000,'paid'],
    ['Labor','033','9477','2026-10-16','50948',4000,'paid'],
    ['Labor','035','9477','2026-10-21','51335',4000,'paid'],
    ['Labor','036','9477','2026-11-10','52801',4000,'sent'],
    ['Labor','037','9477','2026-11-04','52362',4000,'sent'],
    ['Labor','038','9477','2026-11-19','53420',4000,'sent'],
    ['Labor','039','9477','2026-11-18','53246',4000,'sent'],
    ['Labor','040','9477','2026-11-20','53458',7200,'sent'],
    ['Labor','041','9477','2026-11-25','53820',3200,'sent'],
    ['Labor','042','9477','2026-12-04','54170',2000,'sent'],
    ['Labor','043','9248','2026-12-02','54014',1000,'sent'],
    ['Labor','044','9476','2026-12-04','54256',1000,'sent'],
    ['Labor','045','9477','2026-12-07','54374',2400,'sent'],
    ['Labor','046','9476','2026-12-07','54344',1000,'sent'],
    ['Labor','047','9248','2026-12-11','54670',1000,'sent']
  ];

  const findCli = (cid) => DEFAULT_CLIENTS.find(c => c.customerId === cid) || DEFAULT_CLIENTS[0];
  const out = [];

  rawProposals.forEach((p, idx) => {
    const [docNum, cid, date, total, status] = p;
    const c = findCli(cid);
    const qty = Math.round(total / 50);
    out.push({
      uid: `seed_prop_${idx}_${docNum}`,
      type: 'PROPOSAL',
      docNum,
      date,
      terms: 'Net 15 days',
      poNum: '',
      notes: '',
      clientUid: c.uid,
      clientType: c.type,
      customerId: c.customerId,
      clientName: c.name,
      project: c.project,
      clientAddress: c.address,
      clientCity: c.city,
      clientState: c.state,
      clientZip: c.zip,
      cmName: c.cmName,
      cmEmail: c.cmEmail,
      ocName: c.ocName,
      ocEmail: c.ocEmail,
      personalEmail: c.personalEmail,
      items: [{ description: 'General labor, site clean up (interior/exterior)', qty, unitPrice: 50 }],
      status
    });
  });

  rawInvoices.forEach((inv, idx) => {
    const [workType, docNum, cid, date, poNum, total, status] = inv;
    const c = findCli(cid);
    const qty = workType === 'Warranty' ? 1 : Math.round(total / 50);
    const unitPrice = workType === 'Warranty' ? total : 50;
    out.push({
      uid: `seed_inv_${idx}_${docNum}`,
      type: 'INVOICE',
      docNum,
      date,
      terms: 'Net 15 days',
      poNum,
      notes: '',
      clientUid: c.uid,
      clientType: c.type,
      customerId: c.customerId,
      clientName: c.name,
      project: c.project,
      clientAddress: c.address,
      clientCity: c.city,
      clientState: c.state,
      clientZip: c.zip,
      cmName: c.cmName,
      cmEmail: c.cmEmail,
      ocName: c.ocName,
      ocEmail: c.ocEmail,
      personalEmail: c.personalEmail,
      items: [{ description: workType === 'Warranty' ? 'Warranty / Punch-list service' : 'General labor, site clean up (interior/exterior)', qty, unitPrice }],
      status
    });
  });

  return out;
}
