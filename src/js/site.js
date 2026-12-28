// src/js/site.js — shared chrome behavior: mobile nav toggle + footer year fill.
document.addEventListener('DOMContentLoaded', () => {
  const burger = document.querySelector('.hamburger-menu');
  const menu = document.querySelector('nav ul');
  if (burger && menu) {
    const toggle = () => {
      const open = menu.classList.toggle('show');
      burger.setAttribute('aria-expanded', String(open));
    };
    burger.addEventListener('click', toggle);
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && menu.classList.contains('show')) {
        toggle();
        burger.focus();
      }
    });
  }

  const year = document.getElementById('current-year');
  if (year) {
    year.textContent = String(new Date().getFullYear());
  }
});
