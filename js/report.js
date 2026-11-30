function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function initReportPage() {
  const incidents = KhaytStorage.getIncidents();
  const select = document.getElementById("reportIncidentSelect");
  const activeId = KhaytStorage.getActiveIncidentId();

  select.innerHTML = incidents
    .map((inc) => `<option value="${inc.id}">${escapeHtml(inc.title)}</option>`)
    .join("");

  if (activeId) select.value = activeId;

  select.onchange = () => {
    KhaytStorage.setActiveIncidentId(select.value);
    renderReport();
  };

  document.getElementById("printReportBtn").onclick = () => window.print();
  document.getElementById("downloadJsonBtn").onclick = () => {
    const inc = KhaytStorage.getActiveIncident();
    if (!inc) return;
    const evalRes = KhaytInspector.evaluateIncident(inc);
    const payload = {
      ...inc,
      risk_score: evalRes.riskScore,
      inspected_artifacts: evalRes.inspectedArtifacts,
      remediation_actions: evalRes.actions,
      exported_at: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `khayt_report_${inc.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  renderReport();
}

function renderReport() {
  const container = document.getElementById("reportContainer");
  const inc = KhaytStorage.getActiveIncident();
  if (!inc) {
    container.innerHTML = `<p class="muted">لا توجد حادثة محددة لعرض تقريرها.</p>`;
    return;
  }

  const evalRes = KhaytInspector.evaluateIncident(inc);
  const doneCount = evalRes.actions.filter((a) => a.is_completed).length;

  const artifactsRows = evalRes.inspectedArtifacts
    .map(
      (a) => `
      <tr>
        <td>${escapeHtml(a.identifier)}</td>
        <td>${escapeHtml(a.artifact_type)}</td>
        <td>${escapeHtml(a.assessed_status)}</td>
        <td>${escapeHtml(a.inspection_summary)}</td>
        <td>${escapeHtml(a.evidence_notes || "—")}</td>
      </tr>
    `
    )
    .join("");

  const actionsItems = evalRes.actions
    .map(
      (act) => `
      <li>
        <strong>${act.is_completed ? "✓ [منجز]" : "○ [قيد التنفيذ]"}</strong>
        ${escapeHtml(act.title)}
      </li>
    `
    )
    .join("");

  container.innerHTML = `
    <div class="card-header-row">
      <div>
        <h2>تقرير حادثة رقمية — منصة خَيْط (KHAYT)</h2>
        <p class="muted small">تاريخ الإصدار: ${new Date().toLocaleString("ar-EG")}</p>
      </div>
      <span class="pill pill-${inc.severity}">${escapeHtml(inc.severity).toUpperCase()}</span>
    </div>

    <div class="report-summary-grid">
      <div><strong>عنوان الحادثة:</strong> ${escapeHtml(inc.title)}</div>
      <div><strong>الحالة الحالية:</strong> ${escapeHtml(inc.status)}</div>
      <div><strong>مؤشر الخطر المتبقي:</strong> ${evalRes.riskScore}%</div>
      <div><strong>الإجراءات المنجزة:</strong> ${doneCount} من ${evalRes.actions.length}</div>
    </div>

    <p><strong>الوصف:</strong> ${escapeHtml(inc.description || "لا يوجد وصف")}</p>

    <h3>1. الآثار الرقمية ونتائج الفحص التلقائي</h3>
    <table class="report-table">
      <thead>
        <tr>
          <th>المعرّف</th>
          <th>النوع</th>
          <th>نتيجة الفحص</th>
          <th>تفاصيل التقييم</th>
          <th>الدليل / الملاحظة</th>
        </tr>
      </thead>
      <tbody>
        ${artifactsRows || "<tr><td colspan='5'>لا توجد آثار مسجلة</td></tr>"}
      </tbody>
    </table>

    <h3>2. سجل الإجراءات الوقائية</h3>
    <ul class="report-actions-list">
      ${actionsItems || "<li>لا توجد إجراءات</li>"}
    </ul>
  `;
}

initReportPage();
