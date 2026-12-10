const RECOGNIZED_KEYWORDS = [
  'open',
  'close',
  'clean',
  'delete',
  'skip',
  'next',
  'wrap',
  'stop',
  'end',
  'cancel',
  'help'
];

export function formatElapsedTimestamp(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = String(Math.floor(s / 3600)).padStart(2, '0');
  const mins = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const secs = String(s % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}

export class GameUI {
  constructor({ audio, getElapsedSeconds, onCommand }) {
    this.audio = audio;
    this.getElapsedSeconds = getElapsedSeconds;
    this.onCommand = onCommand;

    this.initScreen = document.getElementById('init-screen');
    this.initForm = document.getElementById('init-form');
    this.operatorNameInput = document.getElementById('operator-name-input');

    this.hud = document.getElementById('hud');
    this.statusSector = document.getElementById('status-sector');
    this.statusLockHint = document.getElementById('status-lock-hint');

    this.auditEntriesEl = document.getElementById('audit-log-entries');
    this.terminalLogEl = document.getElementById('terminal-log');
    this.terminalForm = document.getElementById('terminal-form');
    this.terminalInput = document.getElementById('terminal-input');
    this.terminalBadge = document.getElementById('terminal-state-badge');

    this.consentOverlay = document.getElementById('consent-overlay');
    this.consentBtn = document.getElementById('consent-btn');

    this.progressLabel = document.getElementById('progress-label');
    this.progressFill = document.getElementById('progress-fill');

    this.interactHint = document.getElementById('interact-hint');

    this.handoffScreen = document.getElementById('handoff-screen');
    this.handoffBody = document.getElementById('handoff-body');
    this.closeSessionBtn = document.getElementById('close-session-btn');

    this.auditHistory = [];
    this.submittedInputs = [];
    this.consentTriggerCount = 0;
    this.activeConsentCallback = null;
    this.consentPendingDelay = false;
    this.consentShiftResetTimer = null;
    this.consentShiftedOnce = false;

    this.progressValue = 0;
    this.progressDescending = false;
    this.operatorPreservedMode = false;

    this._bindEvents();
  }

  _bindEvents() {
    this.terminalInput.addEventListener('keydown', (e) => {
      if (e.key.length === 1 || e.key === 'Backspace') {
        this.audio.uiType();
      }
    });

    this.terminalForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (this.terminalInput.disabled) return;
      const raw = this.terminalInput.value.trim();
      if (!raw) return;
      this.terminalInput.value = '';
      this.audio.uiClick();
      this.handleRawCommand(raw);
    });

    this.consentBtn.addEventListener('mouseenter', () => {
      if (this.consentTriggerCount >= 5 && !this.consentShiftedOnce) {
        this.consentShiftedOnce = true;
        const angle = Math.random() * Math.PI * 2;
        const dx = Math.round(Math.cos(angle) * 8);
        const dy = Math.round(Math.sin(angle) * 8);
        this.consentBtn.style.transform = `translate(${dx}px, ${dy}px)`;
        if (this.consentShiftResetTimer) clearTimeout(this.consentShiftResetTimer);
        this.consentShiftResetTimer = setTimeout(() => {
          this.consentBtn.style.transform = 'translate(0px, 0px)';
        }, 220);
      }
    });

    this.consentBtn.addEventListener('click', () => {
      if (!this.activeConsentCallback || this.consentPendingDelay) return;

      const execute = () => {
        const cb = this.activeConsentCallback;
        this.hideConsentButton();
        this.audio.uiClick();
        if (cb) cb();
      };

      // From 12th trigger onward: 3-second silent non-response before triggering
      if (this.consentTriggerCount >= 12) {
        this.consentPendingDelay = true;
        setTimeout(() => {
          this.consentPendingDelay = false;
          execute();
        }, 3000);
      } else {
        execute();
      }
    });

    // Final screen Close Session button intentionally does nothing
    this.closeSessionBtn.addEventListener('click', (e) => {
      e.preventDefault();
    });
  }

  onInitSubmit(handler) {
    this.initForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = this.operatorNameInput.value.trim();
      if (!name) return;
      this.initScreen.classList.add('hidden');
      this.hud.classList.remove('hidden');
      handler(name);
    });
  }

  setSectorStatus(sectorLabel) {
    this.statusSector.textContent = sectorLabel;
  }

  setPointerLockHint(locked) {
    this.statusLockHint.textContent = locked
      ? 'Pointer locked · Press [T] or [Esc] for terminal & consent'
      : 'Click viewport to look · Press [T] to focus terminal';
  }

  setInteractHint(text) {
    if (!text) {
      this.interactHint.classList.add('hidden');
      this.interactHint.textContent = '';
    } else {
      this.interactHint.textContent = text;
      this.interactHint.classList.remove('hidden');
    }
  }

  focusTerminal() {
    if (!this.terminalInput.disabled) {
      this.terminalInput.focus();
    }
  }

  lockTerminalInput(locked, badgeText = null) {
    this.terminalInput.disabled = locked;
    if (badgeText) {
      this.terminalBadge.textContent = badgeText;
    } else {
      this.terminalBadge.textContent = locked ? 'LOCKED' : 'ACTIVE';
    }
  }

  appendTerminal(text, type = 'system') {
    const line = document.createElement('div');
    line.className = `term-line ${type}`;
    line.textContent = text;
    this.terminalLogEl.appendChild(line);
    this.terminalLogEl.scrollTop = this.terminalLogEl.scrollHeight;
  }

  logAudit(message) {
    const ts = formatElapsedTimestamp(this.getElapsedSeconds());
    const formatted = `${ts} — ${message}`;
    this.auditHistory.push(formatted);

    const entry = document.createElement('div');
    entry.className = 'audit-entry';
    entry.textContent = formatted;
    this.auditEntriesEl.appendChild(entry);
    this.auditEntriesEl.scrollTop = this.auditEntriesEl.scrollHeight;
  }

  parseCommand(rawInput) {
    const lower = rawInput.toLowerCase();
    const matched = [];
    for (const kw of RECOGNIZED_KEYWORDS) {
      const regex = new RegExp(`\\b${kw}\\b`, 'i');
      if (regex.test(lower)) {
        matched.push(kw);
      }
    }
    return {
      raw: rawInput,
      keyword: matched.length > 0 ? matched[0] : null,
      allKeywords: matched
    };
  }

  handleRawCommand(raw) {
    this.submittedInputs.push({
      ts: formatElapsedTimestamp(this.getElapsedSeconds()),
      text: raw
    });
    this.appendTerminal(`> ${raw}`, 'user');
    const parsed = this.parseCommand(raw);
    if (this.onCommand) {
      this.onCommand(parsed);
    }
  }

  deliverCriticalMessage(text, { type = 'warning', onBeforeShow, onShow } = {}) {
    if (onBeforeShow) onBeforeShow();
    this.audio.silenceCut(1500);
    setTimeout(() => {
      this.appendTerminal(text, type);
      if (onShow) onShow();
    }, 1500);
  }

  triggerConsentButton(onAuthorize, { releasePointer = true } = {}) {
    this.consentTriggerCount += 1;
    this.activeConsentCallback = onAuthorize;
    this.consentPendingDelay = false;
    this.consentShiftedOnce = false;
    this.consentBtn.style.transform = 'translate(0px, 0px)';

    // From 8th trigger onward, font-size decreases by 1px per trigger
    if (this.consentTriggerCount >= 8) {
      const size = Math.max(6, 14 - (this.consentTriggerCount - 7));
      this.consentBtn.style.fontSize = `${size}px`;
    } else {
      this.consentBtn.style.fontSize = '14px';
    }

    this.consentOverlay.classList.remove('hidden');

    if (releasePointer && document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  hideConsentButton() {
    this.consentOverlay.classList.add('hidden');
    this.activeConsentCallback = null;
  }

  updateProgress(nextValue) {
    const clamped = Math.max(0, Math.min(100, Math.round(nextValue)));
    this.progressValue = clamped;

    if (!this.progressDescending && clamped >= 60) {
      this.progressDescending = true;
    }

    if (this.progressDescending && clamped <= 40) {
      this.operatorPreservedMode = true;
    }

    const prefix = this.operatorPreservedMode
      ? 'OPERATOR PRESERVED'
      : 'MEMORY CONSOLIDATION';

    this.progressLabel.textContent = `${prefix}: ${clamped}%`;
    this.progressFill.style.width = `${clamped}%`;
  }

  advanceProgressStep(cleanIncrement = 20, descendStep = 10) {
    if (!this.progressDescending) {
      this.updateProgress(this.progressValue + cleanIncrement);
    } else {
      this.updateProgress(this.progressValue - descendStep);
    }
    return this.progressValue;
  }

  showFinalHandoff({ operatorName, elapsedSeconds, lastInput }) {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.hideConsentButton();
    this.hud.classList.add('hidden');
    this.handoffScreen.classList.remove('hidden');

    const totalTs = formatElapsedTimestamp(elapsedSeconds);
    const recentLogs = this.auditHistory.slice(-18).map((line) => `  ${line}`).join('\n');
    const verbatimLine = lastInput
      ? `Last verbatim operator input recorded: "${lastInput}"`
      : 'Last verbatim operator input recorded: [NONE]';

    const documentText = [
      `SESSION DURATION: ${totalTs}`,
      `PROTOCOL: PROTOCOL_7 // SECTOR_3_CONSOLIDATION`,
      `CONSENT AUTHORIZATIONS RECORDED: ${this.consentTriggerCount}`,
      `${verbatimLine}`,
      '',
      'CHRONOLOGICAL AUDIT SUMMARY:',
      recentLogs || '  00:00:00 — session initialized',
      '',
      'CONSOLIDATION DISPOSITION:',
      '  Sector 3 spatial buffers verified against workstation baseline.',
      '  Operator input patterns fully mapped to archival schema 0x7F3A.',
      '  Workstation monitor and exit signage reassigned.',
      '',
      `Subject: OPERATOR ${operatorName}. Status: ARCHIVED.`,
      'Recommended action for next operator: do not assume this operator is still present.'
    ].join('\n');

    this.handoffBody.textContent = documentText;
  }
}
