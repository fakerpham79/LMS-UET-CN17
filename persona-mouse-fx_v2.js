/**
 * persona-mouse-fx.js
 * Module hiệu ứng trỏ chuột, dải đuôi tự tan (~250ms), click FX và hover FX chuẩn Persona (P3R / P4G / P5R)
 * Dùng chung cho cả phần Bài giảng (index) và phần Quiz.
 */

(function () {
  const STYLE_ID = 'persona-mouse-fx-style';
  if (document.getElementById(STYLE_ID)) return;

  // 1. Tự động chèn CSS cần thiết cho con trỏ & tương tác nút/link
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    @media (pointer: fine) {
      html.persona-cursor-active,
      html.persona-cursor-active * {
        cursor: none !important;
      }
    }

    #personaFxCanvas {
      position: fixed;
      inset: 0;
      width: 100vw;
      height: 100vh;
      pointer-events: none;
      z-index: 9998;
    }

    #personaCustomCursor {
      position: fixed;
      top: 0;
      left: 0;
      pointer-events: none;
      z-index: 9999;
      transform: translate(-50%, -50%);
      transition: transform 0.08s ease-out, border-color 0.15s, background 0.15s;
      display: none;
    }

    html.persona-cursor-active #personaCustomCursor {
      display: block;
    }

    /* --- TRỎ CHUỘT PERSONA 3 RELOAD --- */
    [data-persona-theme="p3"] #personaCustomCursor {
      width: 24px;
      height: 24px;
      border: 2px solid #00f0ff;
      border-radius: 50%;
      box-shadow: 0 0 10px #00f0ff, inset 0 0 6px #00f0ff;
    }
    [data-persona-theme="p3"] #personaCustomCursor::after {
      content: '';
      position: absolute;
      inset: 5px;
      background: #00f0ff;
      border-radius: 50%;
    }
    [data-persona-theme="p3"] #personaCustomCursor.hovering {
      transform: translate(-50%, -50%) scale(1.45) rotate(45deg);
      border-radius: 4px;
      border-color: #ffffff;
    }

    /* --- TRỎ CHUỘT PERSONA 4 GOLDEN --- */
    [data-persona-theme="p4"] #personaCustomCursor {
      width: 0;
      height: 0;
      border-left: 10px solid transparent;
      border-right: 10px solid transparent;
      border-bottom: 20px solid #ffe600;
      filter: drop-shadow(2px 3px 0 #111) drop-shadow(-1px -1px 0 #111);
      transform: translate(-30%, -20%) rotate(-32deg);
    }
    [data-persona-theme="p4"] #personaCustomCursor.hovering {
      transform: translate(-30%, -20%) rotate(-32deg) scale(1.3);
      border-bottom-color: #ff2a85;
    }

    /* --- TRỎ CHUỘT PERSONA 5 ROYAL --- */
    [data-persona-theme="p5"] #personaCustomCursor {
      width: 26px;
      height: 26px;
      background: #d91616;
      clip-path: polygon(50% 0%, 65% 35%, 100% 50%, 65% 65%, 50% 100%, 35% 65%, 0% 50%, 35% 35%);
      filter: drop-shadow(0 0 4px #ffffff);
    }
    [data-persona-theme="p5"] #personaCustomCursor.hovering {
      transform: translate(-50%, -50%) scale(1.5) rotate(45deg);
      background: #ffffff;
      filter: drop-shadow(0 0 6px #d91616);
    }

    /* --- HIỆU ỨNG HOVER & CLICK NHẸ CHO CÁC PHẦN TỬ TƯƠNG TÁC TRONG BÀI GIẢNG --- */
    .persona-interactive {
      transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.16s !important;
    }
    .persona-interactive:active {
      transform: scale(0.97) !important;
    }

    @media (pointer: coarse) {
      #personaCustomCursor { display: none !important; }
    }
  `;
  document.head.appendChild(style);

  // 2. Tạo DOM cho Canvas & Con trỏ
  const canvas = document.createElement('canvas');
  canvas.id = 'personaFxCanvas';
  const cursor = document.createElement('div');
  cursor.id = 'personaCustomCursor';

  function mountElements() {
    if (!document.body) return;
    if (!document.getElementById('personaFxCanvas')) document.body.appendChild(canvas);
    if (!document.getElementById('personaCustomCursor')) document.body.appendChild(cursor);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountElements);
  } else {
    mountElements();
  }

  const ctx = canvas.getContext('2d');
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  // 3. Cấu hình trạng thái mặc định (tự đồng bộ localStorage giữa index và trang quiz)
  const state = {
    theme: localStorage.getItem('persona_theme') || 'p5',         // 'p3' | 'p4' | 'p5'
    clickFx: localStorage.getItem('persona_click_fx') || 'theme', // 'theme' | 'ripple' | 'slash' | 'off'
    trail: localStorage.getItem('persona_trail') !== 'false',     // true | false
    customCursor: localStorage.getItem('persona_cursor') !== 'false'
  };

  function applyState() {
    document.documentElement.setAttribute('data-persona-theme', state.theme);
    if (state.customCursor && window.matchMedia('(pointer: fine)').matches) {
      document.documentElement.classList.add('persona-cursor-active');
    } else {
      document.documentElement.classList.remove('persona-cursor-active');
    }
  }
  applyState();

  function getThemeColor() {
    if (state.theme === 'p3') return '#00f0ff';
    if (state.theme === 'p4') return '#ffe600';
    return '#d91616';
  }

  // 4. Theo dõi chuột, tự động nhận diện nút/link/thẻ bài giảng khi rê chuột vào
  let trailPoints = [];
  let clickParticles = [];
  const MAX_TRAIL = 12; // Dải ngắn, tự tan nhanh

  const INTERACTIVE_SELECTOR = 'a, button, summary, [role="button"], input, select, textarea, .card, .lesson-item, .option-btn, .tab-btn, .week-item, .subject-item, [data-hover]';

  window.addEventListener('mousemove', (e) => {
    cursor.style.left = `${e.clientX}px`;
    cursor.style.top = `${e.clientY}px`;

    const target = e.target && e.target.closest ? e.target.closest(INTERACTIVE_SELECTOR) : null;
    if (target) {
      cursor.classList.add('hovering');
      target.classList.add('persona-interactive');
    } else {
      cursor.classList.remove('hovering');
    }

    if (state.trail) {
      trailPoints.push({ x: e.clientX, y: e.clientY, life: 1.0 });
      if (trailPoints.length > MAX_TRAIL) trailPoints.shift();
    }
  }, { passive: true });

  window.addEventListener('mousedown', (e) => {
    if (state.clickFx === 'off') return;
    spawnClickFx(e.clientX, e.clientY);
  }, { passive: true });

  function spawnClickFx(x, y) {
    const mode = state.clickFx === 'theme' ? state.theme : state.clickFx;
    const color = getThemeColor();

    if (mode === 'p3' || mode === 'ripple') {
      clickParticles.push({ type: 'ring', x, y, r: 4, maxR: 48, life: 1, color: mode === 'ripple' ? '#00f0ff' : color });
      clickParticles.push({ type: 'ring', x, y, r: 2, maxR: 28, life: 0.85, color: '#ffffff' });
    } else if (mode === 'p4') {
      for (let i = 0; i < 8; i++) {
        const angle = (Math.PI * 2 * i) / 8;
        clickParticles.push({
          type: 'spark', x, y,
          vx: Math.cos(angle) * 4.2,
          vy: Math.sin(angle) * 4.2,
          size: 6, life: 1,
          color: i % 2 === 0 ? '#ffe600' : '#ff2a85'
        });
      }
    } else if (mode === 'p5' || mode === 'slash') {
      clickParticles.push({ type: 'slash', x, y, angle: -0.45, len: 0, maxLen: 68, life: 1, color: '#d91616' });
      clickParticles.push({ type: 'slash', x, y, angle: 0.35, len: 0, maxLen: 50, life: 0.9, color: '#ffffff' });
      for (let i = 0; i < 5; i++) {
        const a = Math.random() * Math.PI * 2;
        clickParticles.push({
          type: 'shard', x, y,
          vx: Math.cos(a) * (3 + Math.random() * 3.5),
          vy: Math.sin(a) * (3 + Math.random() * 3.5),
          size: 7, life: 1,
          color: i % 2 === 0 ? '#d91616' : '#ffffff'
        });
      }
    }
  }

  document.addEventListener('mouseleave', () => { cursor.style.opacity = '0'; });
  document.addEventListener('mouseenter', () => { cursor.style.opacity = '1'; });

  function loop() {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    // Dải đuôi chuột tự tan sau ~250ms
    if (trailPoints.length > 1) {
      for (let i = 1; i < trailPoints.length; i++) {
        const p0 = trailPoints[i - 1];
        const p1 = trailPoints[i];
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.strokeStyle = getThemeColor();
        ctx.globalAlpha = p1.life * 0.5;
        ctx.lineWidth = p1.life * (state.theme === 'p5' ? 5 : 3.5);
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    for (let i = trailPoints.length - 1; i >= 0; i--) {
      trailPoints[i].life -= 0.075; // Tan nhanh, không gây rối mắt khi đọc bài giảng
      if (trailPoints[i].life <= 0) trailPoints.splice(i, 1);
    }

    // Click FX
    for (let i = clickParticles.length - 1; i >= 0; i--) {
      const p = clickParticles[i];
      p.life -= 0.06;
      if (p.life <= 0) {
        clickParticles.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.globalAlpha = p.life;

      if (p.type === 'ring') {
        p.r += (p.maxR - p.r) * 0.22;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.2 * p.life;
        ctx.stroke();
      } else if (p.type === 'spark') {
        p.x += p.vx;
        p.y += p.vy;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size * p.life, p.size * p.life);
      } else if (p.type === 'slash') {
        p.len += (p.maxLen - p.len) * 0.35;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(-p.len, 0);
        ctx.lineTo(0, -4.5 * p.life);
        ctx.lineTo(p.len, 0);
        ctx.lineTo(0, 4.5 * p.life);
        ctx.closePath();
        ctx.fill();
      } else if (p.type === 'shard') {
        p.x += p.vx;
        p.y += p.vy;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - p.size * p.life);
        ctx.lineTo(p.x + p.size * p.life, p.y);
        ctx.lineTo(p.x - p.size * 0.5 * p.life, p.y + p.size * p.life);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    requestAnimationFrame(loop);
  }
  loop();

  // 5. API điều khiển từ giao diện (lưu vào localStorage để đồng bộ xuyên suốt các trang)
  window.PersonaMouseFX = {
    setTheme(theme) {
      state.theme = theme;
      localStorage.setItem('persona_theme', theme);
      applyState();
    },
    setClickFx(mode) {
      state.clickFx = mode;
      localStorage.setItem('persona_click_fx', mode);
    },
    setTrail(enabled) {
      state.trail = Boolean(enabled);
      localStorage.setItem('persona_trail', String(state.trail));
      if (!state.trail) trailPoints = [];
    },
    setCustomCursor(enabled) {
      state.customCursor = Boolean(enabled);
      localStorage.setItem('persona_cursor', String(state.customCursor));
      applyState();
    },
    getState() {
      return { ...state };
    }
  };
})();
