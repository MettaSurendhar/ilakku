// Applies the saved light or dark choice before the page draws, so it doesn't flash.
try { var t = localStorage.getItem('ilakku-theme'); if (t) document.documentElement.setAttribute('data-theme', t); } catch (e) {}
