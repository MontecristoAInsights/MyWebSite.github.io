/* Footer product navigation reuses the existing selector. */
document.querySelectorAll('[data-footer-product]').forEach(link => {
  link.addEventListener('click', () => {
    const tab = document.getElementById('tab-' + link.dataset.footerProduct);
    if (tab) tab.click();
  });
});
