(() => {
  'use strict';
  document.querySelectorAll('[data-copy-sadaqah]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const raw = btn.getAttribute('data-copy-sadaqah') || '762967919';
      const label = btn.getAttribute('data-provider') || 'Mobile Money';
      let ok = false;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(raw);
          ok = true;
        }
      } catch (_) {}
      if (!ok) {
        try {
          const ta = document.createElement('textarea');
          ta.value = raw;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          ok = document.execCommand('copy');
          document.body.removeChild(ta);
        } catch (_) {}
      }
      const tag = btn.querySelector('.sdq-tag');
      const feedback = document.getElementById('sdq-feedback');
      btn.classList.add('is-copied');
      if (tag) tag.textContent = 'Copié ✓';
      if (feedback) {
        feedback.textContent = `Numéro ${label} copié (76 296 79 19) — BarakAllahu fik !`;
        feedback.hidden = false;
      }
      setTimeout(() => {
        btn.classList.remove('is-copied');
        if (tag) tag.textContent = 'Copier';
      }, 2200);
    });
  });
})();
