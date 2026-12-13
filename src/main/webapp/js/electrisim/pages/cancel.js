// Script of cancel.html: "Try Again" goes back to the page before (the checkout). A listener instead of an
// inline onclick, so the web build's Content-Security-Policy (src/main/webapp/_headers) needs no 'unsafe-inline'.
document.getElementById('try-again').addEventListener('click', function (e) {
    e.preventDefault();
    window.history.back();
});
