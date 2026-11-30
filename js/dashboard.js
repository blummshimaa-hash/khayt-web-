let graphZoom = 1;
let hideCompletedActions = false;
let toastTimer = null;

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function showToast(message, isError = false) {
  const el = document.getElementById("toastBanner");
  if (!el) return;
  el.textContent = message;
  el.className = `toast ${isError ? "toast-error" : "toast-success"}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 3000);
}

function renderAll() {
  const incidents = KhaytStorage.getIncidents();
  const active = KhaytStorage.getActiveIncident();

  document.getElementById("incidentCountBadge").textContent = incidents.length;
  renderSidebar(incidents, active ? active.id : null);

  if (!active) {
    document.getElementById("emptyState").classList.remove("hidden");
    document.getElementById("incidentDetail").classList.add("hidden");
    return;
  }

  document.getElementById("emptyState").classList.add("hidden");
  document.getElementById("incidentDetail").classList.remove("hidden");

  const evalRes = KhaytInspector.evaluateIncident(active);

  document.getElementById("incTitle").textContent = active.title;
  document.getElementById("incDescription").textContent = active.description || "لا يوجد وصف إضافي";
  document.getElementById("incSeverity").textContent = (active.severity || "high").toUpperCase();
  document.getElementById("incSeverity").className = `pill pill-${active.severity || "high"}`;
  document.getElementById("incStatus").textContent = active.status || "open";
  document.getElementById("incDate").textContent = active.incident_date
    ? new Date(active.incident_date).toLocaleDateString("ar-EG")
    : "";

  const score = evalRes.riskScore;
  document.getElementById("riskScoreValue").textContent = `${score}%`;
  const riskCard = document.getElementById("riskCard");
  riskCard.className = "risk-box " + (score >= 70 ? "risk-high" : score >= 35 ? "risk-mid" : "risk-low");

  const actions = evalRes.actions;
  const doneCount = actions.filter((a) => a.is_completed).length;
  const pct = actions.length ? Math.round((doneCount / actions.length) * 100) : 100;
  document.getElementById("remediationProgressText").textContent = `${doneCount} / ${actions.length} (${pct}%)`;
  document.getElementById("remediationProgressBar").style.width = `${pct}%`;

  populateEdgeSelects(evalRes.inspectedArtifacts);
  renderEdgesList(evalRes.inspectedArtifacts, active.edges || []);
  renderArtifactsList(evalRes.inspectedArtifacts);
  renderActionsList(actions);
  renderDependencyGraph(evalRes.inspectedArtifacts, active.edges || [], evalRes.propagatedNodes);
}

function renderSidebar(incidents, activeId) {
  const list = document.getElementById("incidentsList");
  list.innerHTML = "";
  incidents.forEach((inc) => {
    const evalRes = KhaytInspector.evaluateIncident(inc);
    const item = document.createElement("div");
    item.className = `incident-item ${inc.id === activeId ? "active" : ""}`;
    item.onclick = () => {
      KhaytStorage.setActiveIncidentId(inc.id);
      renderAll();
    };
    item.innerHTML = `
      <div class="incident-item-top">
        <strong>${escapeHtml(inc.title)}</strong>
        <span class="pill pill-${inc.severity}">${escapeHtml(inc.severity)}</span>
      </div>
      <div class="incident-item-meta">
        <span>خطر: ${evalRes.riskScore}%</span>
        <span>آثار: ${(inc.artifacts || []).length}</span>
      </div>
    `;
    list.appendChild(item);
  });
}

function populateEdgeSelects(artifacts) {
  const srcSelect = document.getElementById("edgeSource");
  const tgtSelect = document.getElementById("edgeTarget");
  const options = artifacts
    .map((a) => `<option value="${a.id}">${escapeHtml(a.identifier)} (${escapeHtml(a.artifact_type)})</option>`)
    .join("");

  srcSelect.innerHTML = options || `<option value="">لا توجد آثار بعد</option>`;
  tgtSelect.innerHTML = options || `<option value="">لا توجد آثار بعد</option>`;

  if (artifacts.length > 1) {
    tgtSelect.value = artifacts[1].id;
  }
}

function renderEdgesList(artifacts, edges) {
  const box = document.getElementById("edgesList");
  const map = Object.fromEntries(artifacts.map((a) => [a.id, a]));
  if (!edges.length) {
    box.innerHTML = `<p class="muted small">لا توجد روابط اعتمادية مضافة بعد.</p>`;
    return;
  }
  box.innerHTML = edges
    .map((e) => {
      const s = map[e.source_artifact_id]?.identifier || e.source_artifact_id;
      const t = map[e.target_artifact_id]?.identifier || e.target_artifact_id;
      return `
        <div class="mini-row">
          <span>${escapeHtml(s)} <em>(${escapeHtml(e.relation_type)})</em> ${escapeHtml(t)}</span>
          <button class="btn btn-sm btn-secondary" type="button" onclick="removeEdge('${e.id}')">حذف</button>
        </div>
      `;
    })
    .join("");
}

function renderArtifactsList(artifacts) {
  const list = document.getElementById("artifactsList");
  if (!artifacts.length) {
    list.innerHTML = `<p class="muted small">لم تُضاف آثار رقمية لهذه الحادثة بعد.</p>`;
    return;
  }
  list.innerHTML = "";
  artifacts.forEach((art) => {
    const st = art.assessed_status || art.compromise_status;
    const statusClass = st === "compromised" ? "pill-high" : st === "suspected" ? "pill-mid" : "pill-low";
    const card = document.createElement("div");
    card.className = "artifact-card";
    card.innerHTML = `
      <div class="artifact-top">
        <div>
          <strong>${escapeHtml(art.identifier)}</strong>
          <span class="muted"> [${escapeHtml(art.artifact_type)}]</span>
        </div>
        <div style="display:flex; gap:6px; align-items:center;">
          <span class="pill ${statusClass}">فحص: ${escapeHtml(st)}</span>
          <button class="btn btn-sm btn-secondary" type="button" onclick="removeArtifact('${art.id}')">✕</button>
        </div>
      </div>
      <div class="artifact-flags small">
        <span>2FA: ${art.has_2fa ? "✓" : "✕"}</span>
        <span>كلمة المرور: ${art.password_changed ? "✓" : "✕"}</span>
        <span>الجلسات: ${art.sessions_revoked ? "✓" : "✕"}</span>
      </div>
      <div class="muted small" style="margin-top:6px;">نتيجة الفحص: ${escapeHtml(art.inspection_summary || "")}</div>
      ${art.evidence_notes ? `<div class="ev-badge">ملاحظة/دليل: ${escapeHtml(art.evidence_notes)}</div>` : ""}
    `;
    list.appendChild(card);
  });
}

function renderActionsList(actions) {
  const list = document.getElementById("actionsList");
  const visible = hideCompletedActions ? actions.filter((a) => !a.is_completed) : actions;

  if (!visible.length) {
    list.innerHTML = `<p class="muted small">لا توجد إجراءات معلّقة حالياً.</p>`;
    return;
  }
  list.innerHTML = "";
  visible.forEach((act) => {
    const row = document.createElement("div");
    row.className = `action-item ${act.is_completed ? "done" : ""}`;
    row.innerHTML = `
      <div>
        <div class="action-title">${escapeHtml(act.title)}</div>
        <p class="muted small">${escapeHtml(act.rationale)}</p>
      </div>
      <button class="btn btn-sm ${act.is_completed ? "btn-secondary" : "btn-primary"}" type="button" onclick="toggleAction('${act.key}')">
        ${act.is_completed ? "تم التوثيق ✓" : "تأكيد إتمام الخطوة"}
      </button>
    `;
    list.appendChild(row);
  });
}

function renderDependencyGraph(artifacts, edges, propagatedNodes) {
  const svg = document.getElementById("dependencySvg");
  svg.innerHTML = "";

  const width = 900;
  const height = 360;
  const cx = width / 2;
  const cy = height / 2 - 8;

  if (!artifacts.length) {
    const txt = document.createElementNS("http://www.w3.org/2000/svg", "text");
    txt.setAttribute("x", cx);
    txt.setAttribute("y", cy);
    txt.setAttribute("fill", "#94a3b8");
    txt.setAttribute("text-anchor", "middle");
    txt.textContent = "أضف آثاراً رقمية لظهور خريطة الترابط";
    svg.appendChild(txt);
    return;
  }

  const rootGroup = document.createElementNS("http://www.w3.org/2000/svg", "g");
  rootGroup.setAttribute("transform", `translate(${cx}, ${cy}) scale(${graphZoom}) translate(${-cx}, ${-cy})`);
  svg.appendChild(rootGroup);

  const count = artifacts.length;
  const rx = Math.min(320, Math.max(130, count * 45));
  const ry = Math.min(125, Math.max(85, count * 20));

  const positions = {};
  artifacts.forEach((art, idx) => {
    const angle = (2 * Math.PI * idx) / count - Math.PI / 2;
    positions[art.id] = {
      x: cx + rx * Math.cos(angle),
      y: cy + ry * Math.sin(angle),
    };
  });

  edges.forEach((edge) => {
    const p1 = positions[edge.source_artifact_id];
    const p2 = positions[edge.target_artifact_id];
    if (!p1 || !p2) return;

    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", p1.x);
    line.setAttribute("y1", p1.y);
    line.setAttribute("x2", p2.x);
    line.setAttribute("y2", p2.y);
    line.setAttribute("stroke", "#60a5fa");
    line.setAttribute("stroke-width", "2");
    line.setAttribute("opacity", "0.8");
    rootGroup.appendChild(line);
  });

  const propSet = new Set(propagatedNodes || []);
  artifacts.forEach((art, idx) => {
    const pos = positions[art.id];
    const st = art.assessed_status || art.compromise_status;
    let fillColor = "#22c55e";
    if (st === "compromised") fillColor = "#ef4444";
    else if (st === "suspected" || propSet.has(art.id)) fillColor = "#f59e0b";

    const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    circle.setAttribute("cx", pos.x);
    circle.setAttribute("cy", pos.y);
    circle.setAttribute("r", "18");
    circle.setAttribute("fill", fillColor);
    circle.setAttribute("stroke", "#0f172a");
    circle.setAttribute("stroke-width", "3");
    rootGroup.appendChild(circle);

    const offset = idx % 2 === 0 ? 32 : -24;
    const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
    text.setAttribute("x", pos.x);
    text.setAttribute("y", pos.y + offset);
    text.setAttribute("fill", "#f1f5f9");
    text.setAttribute("font-size", "11");
    text.setAttribute("text-anchor", "middle");
    text.textContent = art.identifier.length > 24 ? art.identifier.slice(0, 22) + "…" : art.identifier;
    rootGroup.appendChild(text);
  });
}

function toggleAction(actionKey) {
  const active = KhaytStorage.getActiveIncident();
  if (!active) return;
  const set = new Set(active.completed_action_keys || []);
  if (set.has(actionKey)) set.delete(actionKey);
  else set.add(actionKey);
  active.completed_action_keys = Array.from(set);
  KhaytStorage.updateIncident(active);
  renderAll();
  showToast("تم تحديث حالة الإجراء ومؤشر الخطر");
}

function removeArtifact(artifactId) {
  const active = KhaytStorage.getActiveIncident();
  if (!active) return;
  active.artifacts = (active.artifacts || []).filter((a) => a.id !== artifactId);
  active.edges = (active.edges || []).filter(
    (e) => e.source_artifact_id !== artifactId && e.target_artifact_id !== artifactId
  );
  KhaytStorage.updateIncident(active);
  renderAll();
  showToast("تم حذف الأثر الرقمي");
}

function removeEdge(edgeId) {
  const active = KhaytStorage.getActiveIncident();
  if (!active) return;
  active.edges = (active.edges || []).filter((e) => e.id !== edgeId);
  KhaytStorage.updateIncident(active);
  renderAll();
  showToast("تم حذف الرابط");
}

document.getElementById("addArtifactForm").onsubmit = (e) => {
  e.preventDefault();
  const active = KhaytStorage.getActiveIncident();
  if (!active) return;

  const atype = document.getElementById("artifactType").value;
  const ident = document.getElementById("artifactIdentifier").value.trim();
  if (!ident) return;

  const exists = (active.artifacts || []).some(
    (a) => a.artifact_type === atype && a.identifier.toLowerCase() === ident.toLowerCase()
  );
  if (exists) {
    showToast("هذا الأثر الرقمي مضاف مسبقاً في هذه الحادثة", true);
    return;
  }

  active.artifacts = active.artifacts || [];
  active.artifacts.push({
    id: KhaytStorage.uid("art"),
    artifact_type: atype,
    identifier: ident,
    compromise_status: document.getElementById("artifactStatus").value,
    has_2fa: document.getElementById("has2fa").checked,
    password_changed: document.getElementById("passwordChanged").checked,
    sessions_revoked: document.getElementById("sessionsRevoked").checked,
    evidence_notes: document.getElementById("artifactNotes").value.trim() || null,
  });

  KhaytStorage.updateIncident(active);
  document.getElementById("addArtifactForm").reset();
  renderAll();
  showToast("تمت إضافة الأثر وإجراء الفحص التلقائي");
};

document.getElementById("addEdgeForm").onsubmit = (e) => {
  e.preventDefault();
  const active = KhaytStorage.getActiveIncident();
  if (!active) return;

  const src = document.getElementById("edgeSource").value;
  const tgt = document.getElementById("edgeTarget").value;
  const rel = document.getElementById("edgeRelation").value;

  if (!src || !tgt || src === tgt) {
    showToast("اختر عنصرين مختلفين للمصدر والهدف", true);
    return;
  }

  const dup = (active.edges || []).some(
    (edge) => edge.source_artifact_id === src && edge.target_artifact_id === tgt && edge.relation_type === rel
  );
  if (dup) {
    showToast("هذا الرابط مسجل مسبقاً", true);
    return;
  }

  active.edges = active.edges || [];
  active.edges.push({
    id: KhaytStorage.uid("edge"),
    source_artifact_id: src,
    target_artifact_id: tgt,
    relation_type: rel,
  });

  KhaytStorage.updateIncident(active);
  renderAll();
  showToast("تم ربط خيط الاعتمادية");
};

document.getElementById("toggleHideCompletedBtn").onclick = (e) => {
  hideCompletedActions = !hideCompletedActions;
  e.target.textContent = hideCompletedActions ? "إظهار الكل" : "إخفاء المنفّذ";
  renderAll();
};

document.getElementById("zoomInBtn").onclick = () => {
  graphZoom = Math.min(2, Number((graphZoom + 0.15).toFixed(2)));
  renderAll();
};
document.getElementById("zoomOutBtn").onclick = () => {
  graphZoom = Math.max(0.6, Number((graphZoom - 0.15).toFixed(2)));
  renderAll();
};
document.getElementById("resetZoomBtn").onclick = () => {
  graphZoom = 1;
  renderAll();
};

document.getElementById("openNewIncidentModal").onclick = () =>
  document.getElementById("newIncidentModal").classList.remove("hidden");
document.getElementById("closeModalBtn").onclick = () =>
  document.getElementById("newIncidentModal").classList.add("hidden");

document.getElementById("newIncidentForm").onsubmit = (e) => {
  e.preventDefault();
  const list = KhaytStorage.getIncidents();
  const created = {
    id: KhaytStorage.uid("inc"),
    title: document.getElementById("incTitleInput").value.trim(),
    description: document.getElementById("incDescInput").value.trim(),
    severity: document.getElementById("incSeverityInput").value,
    status: document.getElementById("incStatusInput").value,
    incident_date: new Date().toISOString(),
    artifacts: [],
    edges: [],
    completed_action_keys: [],
  };
  list.unshift(created);
  KhaytStorage.saveIncidents(list);
  KhaytStorage.setActiveIncidentId(created.id);
  document.getElementById("newIncidentForm").reset();
  document.getElementById("newIncidentModal").classList.add("hidden");
  renderAll();
  showToast("تم إنشاء الحادثة بنجاح");
};

document.getElementById("deleteIncidentBtn").onclick = () => {
  const active = KhaytStorage.getActiveIncident();
  if (!active) return;
  const remaining = KhaytStorage.getIncidents().filter((i) => i.id !== active.id);
  KhaytStorage.saveIncidents(remaining);
  if (remaining.length > 0) KhaytStorage.setActiveIncidentId(remaining[0].id);
  renderAll();
  showToast("تم حذف الحادثة");
};

document.getElementById("resetDemoBtn").onclick = () => {
  KhaytStorage.resetDemo();
  renderAll();
  showToast("تمت استعادة البيانات التجريبية");
};

renderAll();
