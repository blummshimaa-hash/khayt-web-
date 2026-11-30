const KhaytStorage = (function () {
  const DATA_KEY = "khayt_web_incidents_v1";
  const ACTIVE_KEY = "khayt_web_active_id_v1";

  function uid(prefix = "id") {
    return prefix + "_" + Math.random().toString(36).slice(2, 10);
  }

  function createSeedData() {
    const incId = "inc_demo_01";
    const a1 = "art_email_main";
    const a2 = "art_acc_cloud";
    const a3 = "art_dev_tab";
    const a4 = "art_tok_sess";

    return [
      {
        id: incId,
        title: "اشتباه اختراق بريد إلكتروني وحساب مرتبط",
        description: "رصد محاولة تسجيل دخول غير معتادة على البريد الأساسي مع ارتباطه بحساب سحابي وجلسة نشطة.",
        severity: "high",
        status: "investigating",
        incident_date: new Date().toISOString(),
        artifacts: [
          {
            id: a1,
            artifact_type: "email",
            identifier: "analyst@khayt-sec.org",
            compromise_status: "compromised",
            has_2fa: false,
            password_changed: true,
            sessions_revoked: false,
            evidence_notes: "تنبيه دخول من موقع غير معروف",
          },
          {
            id: a2,
            artifact_type: "account",
            identifier: "cloud.khayt-sec.org",
            compromise_status: "suspected",
            has_2fa: false,
            password_changed: false,
            sessions_revoked: false,
            evidence_notes: "مرتبط كبريد استرداد",
          },
          {
            id: a3,
            artifact_type: "device",
            identifier: "Galaxy Tab S9 Ultra",
            compromise_status: "clean",
            has_2fa: true,
            password_changed: true,
            sessions_revoked: true,
            evidence_notes: "تم فحص الجهاز والتأكد من سلامته",
          },
          {
            id: a4,
            artifact_type: "token",
            identifier: "OAuth_Session_#8492",
            compromise_status: "compromised",
            has_2fa: false,
            password_changed: false,
            sessions_revoked: false,
            evidence_notes: "رمز جلسة قديم لم يُلغَ بعد",
          },
        ],
        edges: [
          {
            id: "edge_01",
            source_artifact_id: a1,
            target_artifact_id: a2,
            relation_type: "recovery_email",
          },
          {
            id: "edge_02",
            source_artifact_id: a1,
            target_artifact_id: a4,
            relation_type: "session_token_for",
          },
          {
            id: "edge_03",
            source_artifact_id: a3,
            target_artifact_id: a1,
            relation_type: "logged_in_from",
          },
        ],
        completed_action_keys: ["R02_ROTATE_PASSWORD::" + a1],
      },
    ];
  }

  function getIncidents() {
    try {
      const raw = localStorage.getItem(DATA_KEY);
      if (!raw) {
        const seed = createSeedData();
        saveIncidents(seed);
        return seed;
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return createSeedData();
    }
  }

  function saveIncidents(list) {
    localStorage.setItem(DATA_KEY, JSON.stringify(list));
  }

  function getActiveIncidentId() {
    const id = localStorage.getItem(ACTIVE_KEY);
    const list = getIncidents();
    if (id && list.some((i) => i.id === id)) return id;
    if (list.length > 0) {
      localStorage.setItem(ACTIVE_KEY, list[0].id);
      return list[0].id;
    }
    return null;
  }

  function setActiveIncidentId(id) {
    if (id) localStorage.setItem(ACTIVE_KEY, id);
  }

  function getActiveIncident() {
    const id = getActiveIncidentId();
    if (!id) return null;
    return getIncidents().find((i) => i.id === id) || null;
  }

  function updateIncident(updated) {
    const list = getIncidents().map((i) => (i.id === updated.id ? updated : i));
    saveIncidents(list);
    return updated;
  }

  function resetDemo() {
    const seed = createSeedData();
    saveIncidents(seed);
    setActiveIncidentId(seed[0].id);
    return seed;
  }

  return {
    uid,
    getIncidents,
    saveIncidents,
    getActiveIncidentId,
    setActiveIncidentId,
    getActiveIncident,
    updateIncident,
    resetDemo,
  };
})();
