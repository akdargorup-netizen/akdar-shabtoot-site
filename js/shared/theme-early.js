(function () {
try {
if (localStorage.getItem('app-theme') !== 'forced-dark') return;
var r = document.documentElement;
r.setAttribute('data-theme', 'dark');
r.setAttribute('data-scheme', 'dark');
window.__themeChrome = '#1b1c14';
} catch (e) {   }
})();
