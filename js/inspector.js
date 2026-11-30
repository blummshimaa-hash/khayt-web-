const KhaytInspector = (function () {
  const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

  function inspectArtifact(art, hasCompromisedLink) {
    const atype = (art.artifact_type || "account").toLowerCase();
    const ident = (art.identifier || "").trim();
    const userStatus = (art.compromise_status || "suspected").toLowerCase();
    const findings = [];
    let riskPoints = 0;

    if (atype === "email") {
      if (!EMAIL_RE.test(ident)) {
        findings.push("صيغة البريد الإلكتروني غير قياسية");
        riskPoints += 25;
      } else {
        findings.push("صيغة البريد الإلكتروني صحيحة");
      }
    }

    if (!art.has_2fa) {
      findings.push("المصادقة الثنائية (2FA) غير مفعلة");
      riskPoints += 25;
    } else {
      findings.push("المصادقة الثنائية (2FA) مفعلة");
    }

    if (["email", "account", "token"].includes(atype) && !art.sessions_revoked) {
      findings.push("الجلسات النشطة لم تُنهَ بعد");
      riskPoints += 20;
    }

    if (userStatus === "compromised" && !art.password_changed) {
      findings.push("مبلغ عنه كمخترق ولم تُغيّر كلمة المرور");
      riskPoints += 25;
    } else if (userStatus === "compromised" && art.password_changed) {
      findings.push("تم تغيير كلمة المرور مع وجود سجل اختراق");
      riskPoints += 15;
    }

    if (hasCompromisedLink) {
      findings.push("مرتبط بخيط اعتمادية مع عقدة مخترقة");
      riskPoints += 25;
    }

    let assessedStatus = "clean";
    if (
      riskPoints >= 55 ||
      (userStatus === "compromised" && (!art.password_changed || !art.sessions_revoked || hasCompromisedLink))
    ) {
      assessedStatus = "compromised";
    } else if (riskPoints >= 25 || userStatus === "suspected") {
      assessedStatus = "suspected";
    }

    return {
      assessedStatus,
      riskPoints: Math.min(100, riskPoints),
      summary: findings.join(" • ") || "تم الفحص بدون مؤشرات خطر عالية",
    };
  }

  function evaluateIncident(incident) {
    const artifacts = incident.artifacts || [];
    const edges = incident.edges || [];
    const completedSet = new Set(incident.completed_action_keys || []);

    const directCompromised = new Set(
      artifacts.filter((a) => a.compromise_status === "compromised").map((a) => a.id)
    );

    const linkedToCompromised = new Set();
    edges.forEach((e) => {
      if (directCompromised.has(e.source_artifact_id)) linkedToCompromised.add(e.target_artifact_id);
      if (directCompromised.has(e.target_artifact_id)) linkedToCompromised.add(e.source_artifact_id);
    });

    const inspectedArtifacts = artifacts.map((art) => {
      const check = inspectArtifact(art, linkedToCompromised.has(art.id));
      return {
        ...art,
        assessed_status: check.assessedStatus,
        inspection_summary: check.summary,
        inspection_points: check.riskPoints,
      };
    });

    const actions = [];
    inspectedArtifacts.forEach((art) => {
      const isRisky = art.assessed_status !== "clean";
      if (!art.has_2fa && ["email", "account"].includes(art.artifact_type)) {
        const key = "R01_ENABLE_2FA::" + art.id;
        actions.push({
          key,
          priority: "urgent",
          title: `تفعيل المصادقة الثنائية (2FA) للحساب: ${art.identifier}`,
          rationale: "الحساب يفتقر لطبقة تحقق ثانية مما يسهّل إعادة الاستيلاء عليه.",
          is_completed: completedSet.has(key),
        });
      }
      if (isRisky && !art.password_changed && ["email", "account"].includes(art.artifact_type)) {
        const key = "R02_ROTATE_PASSWORD::" + art.id;
        actions.push({
          key,
          priority: "urgent",
          title: `تغيير كلمة المرور فوراً: ${art.identifier}`,
          rationale: "رُصد مؤشر اختراق أو اشتباه ولم تُحدّث كلمة المرور بعد.",
          is_completed: completedSet.has(key),
        });
      }
      if (!art.sessions_revoked && ["email", "account", "token"].includes(art.artifact_type)) {
        const key = "R03_REVOKE_SESSIONS::" + art.id;
        actions.push({
          key,
          priority: "high",
          title: `إنهاء كافة الجلسات النشطة والرموز (Tokens): ${art.identifier}`,
          rationale: "تغيير كلمة المرور وحده لا يُخرج الجلسات المفتوحة مسبقاً.",
          is_completed: completedSet.has(key),
        });
      }
    });

    const compCount = inspectedArtifacts.filter((a) => a.assessed_status === "compromised").length;
    const suspCount = inspectedArtifacts.filter((a) => a.assessed_status === "suspected").length;
    const urgentPending = actions.filter((a) => !a.is_completed && a.priority === "urgent").length;
    const highPending = actions.filter((a) => !a.is_completed && a.priority === "high").length;

    const rawScore = compCount * 22 + suspCount * 10 + urgentPending * 15 + highPending * 8;
    const riskScore = Math.min(100, rawScore);

    return {
      inspectedArtifacts,
      actions,
      riskScore,
      propagatedNodes: Array.from(linkedToCompromised),
    };
  }

  return {
    inspectArtifact,
    evaluateIncident,
  };
})();
