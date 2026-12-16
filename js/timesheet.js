import { escapeHtml, formatUSD, isoToUSDate, usDateToIso, showToast } from './utils.js';

export function createTimesheetController(ctx) {
  let activeFilterEmployee = 'ALL';
  let activeFilterStatus = 'ALL';

  function getEntries() {
    return ctx.getTimesheetEntries();
  }

  function setEntries(list) {
    ctx.setTimesheetEntries(list);
  }

  function isAdmin() {
    const u = ctx.getCurrentUser();
    return !!(u && u.isAdmin);
  }

  function populateDropdowns() {
    const ops = ctx.getOperators();
    const clients = ctx.getClients();
    const history = ctx.getHistoryList();

    // Select de Funcionário no Formulário (Admin)
    const empSel = document.getElementById('ts-form-employee');
    if (empSel) {
      empSel.innerHTML = ops.map(o =>
        `<option value="${escapeHtml(o.id)}">${escapeHtml(o.name)} (${escapeHtml(o.role)})</option>`
      ).join('');
    }

    // Select de Filtro por Funcionário
    const filterEmpSel = document.getElementById('ts-filter-employee');
    if (filterEmpSel) {
      const prev = filterEmpSel.value || 'ALL';
      filterEmpSel.innerHTML = `<option value="ALL">Todos os Funcionários</option>` +
        ops.map(o => `<option value="${escapeHtml(o.id)}">${escapeHtml(o.name)}</option>`).join('');
      filterEmpSel.value = ops.some(o => o.id === prev) ? prev : 'ALL';
    }

    // Select de Jobsite / Projeto
    const jobSel = document.getElementById('ts-form-jobsite');
    if (jobSel) {
      jobSel.innerHTML = clients.map(c => {
        const label = c.project ? `${c.customerId ? `[${c.customerId}] ` : ''}${c.project}` : c.name;
        return `<option value="${escapeHtml(c.uid)}">${escapeHtml(label)}</option>`;
      }).join('') + `<option value="__OTHER__">Outro / Obra Avulsa</option>`;
    }

    // Select de Invoice Vinculada
    refreshInvoiceDropdownForJobsite();
  }

  function refreshInvoiceDropdownForJobsite() {
    const jobSel = document.getElementById('ts-form-jobsite');
    const invSel = document.getElementById('ts-form-invoice');
    if (!invSel) return;

    const selectedCliUid = jobSel ? jobSel.value : '';
    const invoices = ctx.getHistoryList().filter(d => d.type === 'INVOICE');

    // Prioriza Invoices do mesmo Jobsite no topo
    const matching = invoices.filter(d => d.clientUid === selectedCliUid);
    const others = invoices.filter(d => d.clientUid !== selectedCliUid);

    let html = `<option value="">— Sem Invoice vinculada (Pendente) —</option>`;
    if (matching.length > 0) {
      html += `<optgroup label="Invoices deste Jobsite">` +
        matching.map(d => `<option value="${escapeHtml(d.uid)}">Invoice #${escapeHtml(d.docNum)}${d.poNum ? ` (PO #${escapeHtml(d.poNum)})` : ''} — ${isoToUSDate(d.date)}</option>`).join('') +
        `</optgroup>`;
    }
    if (others.length > 0) {
      html += `<optgroup label="Outras Invoices">` +
        others.slice(0, 30).map(d => `<option value="${escapeHtml(d.uid)}">Invoice #${escapeHtml(d.docNum)} — ${escapeHtml(d.project || d.clientName)}</option>`).join('') +
        `</optgroup>`;
    }
    invSel.innerHTML = html;
  }

  function resetForm() {
    document.getElementById('ts-edit-id').value = '';
    const todayIso = new Date().toISOString().slice(0, 10);
    document.getElementById('ts-form-date-iso').value = todayIso;
    document.getElementById('ts-form-date-us').value = isoToUSDate(todayIso);
    document.getElementById('ts-form-hours').value = '8';
    document.getElementById('ts-form-rate').value = '';
    document.getElementById('ts-form-notes').value = '';
    document.getElementById('ts-form-status').value = 'unpaid';
    populateDropdowns();
  }

  function setQuickHours(hrs) {
    const el = document.getElementById('ts-form-hours');
    if (el) el.value = String(hrs);
  }

  async function saveEntry() {
    if (!isAdmin()) {
      showToast('Apenas administradores podem atribuir horas.', 'error');
      return;
    }

    const editId = document.getElementById('ts-edit-id').value;
    const empId = document.getElementById('ts-form-employee').value;
    const dateIso = usDateToIso(document.getElementById('ts-form-date-us').value) || document.getElementById('ts-form-date-iso').value;
    const hours = parseFloat(document.getElementById('ts-form-hours').value) || 0;
    const rate = parseFloat(document.getElementById('ts-form-rate').value) || 0;
    const clientUid = document.getElementById('ts-form-jobsite').value;
    const invoiceUid = document.getElementById('ts-form-invoice').value;
    const status = document.getElementById('ts-form-status').value;
    const notes = document.getElementById('ts-form-notes').value.trim();

    if (!empId || !dateIso || hours <= 0) {
      showToast('Informe Funcionário, Data (MM/DD/YYYY) e Horas válidas.', 'error');
      return;
    }

    const emp = ctx.getOperators().find(o => o.id === empId) || { id: empId, name: 'Funcionário' };
    const cli = ctx.getClients().find(c => c.uid === clientUid);
    const inv = ctx.getHistoryList().find(d => d.uid === invoiceUid);

    const jobsiteLabel = cli
      ? (cli.project ? `${cli.customerId ? `${cli.customerId} - ` : ''}${cli.project}` : cli.name)
      : 'Obra Avulsa';

    const entry = {
      id: editId || ('ts_' + Date.now()),
      employeeId: emp.id,
      employeeName: emp.name,
      date: dateIso,
      hours,
      hourlyRate: rate,
      clientUid: cli ? cli.uid : '__OTHER__',
      jobsiteName: jobsiteLabel,
      invoiceUid: inv ? inv.uid : '',
      invoiceNum: inv ? inv.docNum : '',
      invoicePo: inv ? (inv.poNum || '') : '',
      status,
      notes,
      updatedBy: ctx.getCurrentUser()?.name || 'Admin'
    };

    const list = [...getEntries()];
    if (editId) {
      const idx = list.findIndex(x => x.id === editId);
      if (idx >= 0) list[idx] = entry;
    } else {
      list.unshift(entry);
    }

    // Ordena por data mais recente
    list.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    setEntries(list);
    await ctx.persistTimesheet();

    ctx.recordAuditLog(
      editId ? 'UPDATED_TIMESHEET' : 'LOGGED_HOURS',
      `${emp.name} (${hours}h)`,
      `${isoToUSDate(dateIso)} • ${jobsiteLabel}${inv ? ` • Inv #${inv.docNum}` : ''}`
    );

    resetForm();
    render();
    showToast('Horas registradas com sucesso!', 'success');
  }

  function editEntry(id) {
    if (!isAdmin()) return;
    const item = getEntries().find(x => x.id === id);
    if (!item) return;

    populateDropdowns();
    document.getElementById('ts-edit-id').value = item.id;
    document.getElementById('ts-form-employee').value = item.employeeId;
    document.getElementById('ts-form-date-iso').value = item.date;
    document.getElementById('ts-form-date-us').value = isoToUSDate(item.date);
    document.getElementById('ts-form-hours').value = item.hours;
    document.getElementById('ts-form-rate').value = item.hourlyRate || '';
    document.getElementById('ts-form-jobsite').value = item.clientUid || '__OTHER__';
    refreshInvoiceDropdownForJobsite();
    document.getElementById('ts-form-invoice').value = item.invoiceUid || '';
    document.getElementById('ts-form-status').value = item.status || 'unpaid';
    document.getElementById('ts-form-notes').value = item.notes || '';

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function deleteEntry(id) {
    if (!isAdmin()) return;
    const target = getEntries().find(x => x.id === id);
    const list = getEntries().filter(x => x.id !== id);
    setEntries(list);
    await ctx.persistTimesheet();
    if (target) {
      ctx.recordAuditLog('DELETED_TIMESHEET', `${target.employeeName} (${target.hours}h)`, isoToUSDate(target.date));
    }
    render();
    showToast('Registro excluído.', 'info');
  }

  async function togglePaidStatus(id) {
    if (!isAdmin()) return;
    const list = [...getEntries()];
    const idx = list.findIndex(x => x.id === id);
    if (idx < 0) return;

    list[idx].status = list[idx].status === 'paid' ? 'unpaid' : 'paid';
    setEntries(list);
    await ctx.persistTimesheet();
    ctx.recordAuditLog(
      'TIMESHEET_STATUS',
      `${list[idx].employeeName} (${list[idx].hours}h)`,
      `Status: ${list[idx].status === 'paid' ? 'Pago' : 'Em Aberto'}`
    );
    render();
    showToast(list[idx].status === 'paid' ? 'Marcado como Pago!' : 'Marcado como Em Aberto.', 'success');
  }

  function getFilteredEntries() {
    const user = ctx.getCurrentUser();
    const admin = isAdmin();
    const q = (document.getElementById('ts-search-input')?.value || '').toLowerCase();

    return getEntries().filter(item => {
      // Operador não-admin vê apenas as próprias horas
      if (!admin && user && item.employeeId !== user.id) return false;
      if (admin && activeFilterEmployee !== 'ALL' && item.employeeId !== activeFilterEmployee) return false;
      if (activeFilterStatus !== 'ALL' && item.status !== activeFilterStatus) return false;
      if (q) {
        const hay = `${item.employeeName} ${item.jobsiteName} ${item.invoiceNum} ${item.invoicePo} ${item.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function sendFilteredHoursToInvoice() {
    if (!isAdmin()) return;
    const filtered = getFilteredEntries();
    if (filtered.length === 0) {
      showToast('Nenhuma hora filtrada para gerar Invoice.', 'error');
      return;
    }

    const totalHours = filtered.reduce((sum, x) => sum + (Number(x.hours) || 0), 0);
    const dates = filtered.map(x => x.date).sort();
    const startUS = isoToUSDate(dates[0]);
    const endUS = isoToUSDate(dates[dates.length - 1]);
    const firstClientUid = filtered.find(x => x.clientUid && x.clientUid !== '__OTHER__')?.clientUid || '';

    ctx.openGeneratorWithHours({
      clientUid: firstClientUid,
      hours: totalHours,
      startUS,
      endUS,
      jobsiteName: filtered[0].jobsiteName
    });
  }

  function render() {
    const admin = isAdmin();
    const formCard = document.getElementById('ts-admin-form-card');
    const listCol = document.getElementById('ts-list-column');
    const empFilterWrap = document.getElementById('ts-filter-employee-wrap');
    const genInvBtn = document.getElementById('btn-ts-to-invoice');

    if (formCard) formCard.classList.toggle('hidden', !admin);
    if (empFilterWrap) empFilterWrap.classList.toggle('hidden', !admin);
    if (genInvBtn) genInvBtn.classList.toggle('hidden', !admin);
    if (listCol) {
      listCol.className = admin ? 'lg:col-span-8 space-y-4' : 'lg:col-span-12 space-y-4';
    }

    const filtered = getFilteredEntries();
    const currentYM = new Date().toISOString().slice(0, 7);

    let totalHoursMonth = 0;
    let openHours = 0;
    let openPayrollCost = 0;
    let unbilledHours = 0;

    filtered.forEach(x => {
      const h = Number(x.hours) || 0;
      const r = Number(x.hourlyRate) || 0;
      if (String(x.date).startsWith(currentYM)) totalHoursMonth += h;
      if (x.status !== 'paid') {
        openHours += h;
        openPayrollCost += h * r;
      }
      if (!x.invoiceUid) unbilledHours += h;
    });

    document.getElementById('ts-kpi-month-hours').textContent = `${totalHoursMonth}h`;
    document.getElementById('ts-kpi-open-hours').textContent = `${openHours}h`;
    document.getElementById('ts-kpi-unbilled-hours').textContent = `${unbilledHours}h`;
    const costEl = document.getElementById('ts-kpi-payroll-cost');
    if (costEl) {
      costEl.textContent = admin ? formatUSD(openPayrollCost) : `${filtered.length} reg.`;
    }

    // Tabela Desktop + Cartões Mobile responsivos
    const tbody = document.getElementById('ts-table-tbody');
    const mobileCards = document.getElementById('ts-mobile-cards');

    if (filtered.length === 0) {
      const emptyMsg = `<tr><td colspan="7" class="py-8 text-center text-slate-400 font-semibold">Nenhum registro de horas encontrado.</td></tr>`;
      if (tbody) tbody.innerHTML = emptyMsg;
      if (mobileCards) mobileCards.innerHTML = `<div class="p-6 text-center text-xs text-slate-400 font-semibold">Nenhum registro de horas encontrado.</div>`;
      return;
    }

    if (tbody) {
      tbody.innerHTML = filtered.map(item => {
        const isPaid = item.status === 'paid';
        const badge = isPaid
          ? `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">Pago</span>`
          : `<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold">Em Aberto</span>`;

        const invBadge = item.invoiceNum
          ? `<button type="button" onclick="loadHistoryDocIntoGenerator('${item.invoiceUid}')" class="px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 text-[10px] font-extrabold tabular-nums">Inv #${escapeHtml(item.invoiceNum)}</button>`
          : `<span class="text-[11px] text-slate-400 font-medium">Sem Invoice</span>`;

        return `
          <tr class="hover:bg-slate-50">
            <td class="py-3 px-2 font-bold text-slate-800 tabular-nums whitespace-nowrap">${isoToUSDate(item.date)}</td>
            <td class="py-3 px-2 font-extrabold text-slate-900">${escapeHtml(item.employeeName)}</td>
            <td class="py-3 px-2">
              <span class="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-900 font-black tabular-nums">${item.hours}h</span>
            </td>
            <td class="py-3 px-2 font-semibold text-slate-700">${escapeHtml(item.jobsiteName)}</td>
            <td class="py-3 px-2">${invBadge}</td>
            <td class="py-3 px-2">${badge}</td>
            <td class="py-3 px-2 text-right space-x-1 whitespace-nowrap">
              ${admin ? `
                <button type="button" onclick="tsTogglePaid('${item.id}')" class="px-2 py-1 rounded-lg ${isPaid ? 'bg-slate-100 text-slate-600' : 'bg-emerald-50 text-emerald-700'} font-bold">${isPaid ? 'Reabrir' : 'Pagar'}</button>
                <button type="button" onclick="tsEditEntry('${item.id}')" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-700">Editar</button>
                <button type="button" onclick="tsDeleteEntry('${item.id}')" class="px-2 py-1 rounded-lg text-red-600 hover:bg-red-50 font-bold">✕</button>
              ` : '<span class="text-[10px] text-slate-400">Somente leitura</span>'}
            </td>
          </tr>
        `;
      }).join('');
    }

    if (mobileCards) {
      mobileCards.innerHTML = filtered.map(item => {
        const isPaid = item.status === 'paid';
        return `
          <div class="p-3.5 rounded-2xl border border-slate-200 bg-white space-y-2 text-xs">
            <div class="flex items-start justify-between gap-2">
              <div>
                <span class="font-black text-slate-900 text-sm">${escapeHtml(item.employeeName)}</span>
                <span class="block text-[11px] font-bold text-slate-500 tabular-nums">${isoToUSDate(item.date)} • ${escapeHtml(item.jobsiteName)}</span>
              </div>
              <span class="px-2.5 py-1 rounded-xl bg-slate-900 text-white font-black text-xs tabular-nums">${item.hours}h</span>
            </div>
            ${item.notes ? `<p class="text-[11px] text-slate-600 bg-slate-50 p-2 rounded-lg">${escapeHtml(item.notes)}</p>` : ''}
            <div class="flex items-center justify-between pt-2 border-t border-slate-100">
              <div class="flex items-center gap-1.5">
                ${item.invoiceNum
                  ? `<button type="button" onclick="loadHistoryDocIntoGenerator('${item.invoiceUid}')" class="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-extrabold">Inv #${escapeHtml(item.invoiceNum)}</button>`
                  : `<span class="px-2 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-bold">Sem Invoice</span>`}
                <span class="px-2 py-0.5 rounded-full ${isPaid ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'} text-[10px] font-extrabold">${isPaid ? 'Pago' : 'Em Aberto'}</span>
              </div>
              ${admin ? `
                <div class="flex items-center gap-1">
                  <button type="button" onclick="tsTogglePaid('${item.id}')" class="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold">${isPaid ? 'Reabrir' : 'Pagar'}</button>
                  <button type="button" onclick="tsEditEntry('${item.id}')" class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold">Editar</button>
                  <button type="button" onclick="tsDeleteEntry('${item.id}')" class="px-2 py-1 rounded-lg text-red-600 font-bold">✕</button>
                </div>
              ` : ''}
            </div>
          </div>
        `;
      }).join('');
    }
  }

  return {
    populateDropdowns,
    refreshInvoiceDropdownForJobsite,
    resetForm,
    setQuickHours,
    saveEntry,
    editEntry,
    deleteEntry,
    togglePaidStatus,
    setFilterEmployee: (val) => { activeFilterEmployee = val; render(); },
    setFilterStatus: (val) => { activeFilterStatus = val; render(); },
    sendFilteredHoursToInvoice,
    render
  };
}
