/**
 * Resizable Dialogs for Electrisim
 * All .geDialog and .mxWindow dialogs can be resized
 */
(function() {
    'use strict';

    function makeResizable(dialogEl) {
        if (!dialogEl || dialogEl.dataset.geResizable === 'true') return;
        dialogEl.classList.add('geResizable');
        dialogEl.dataset.geResizable = 'true';
    }

    /** The lowest edge of what an element shows; what scrolls inside it counts as large as it is. */
    function lowestEdge(el) {
        var box = el.getBoundingClientRect();
        var lowest = box.width > 0 && box.height > 0 ? box.bottom : 0;
        if (getComputedStyle(el).overflowY !== 'visible') return lowest;
        return Array.prototype.reduce.call(el.children, function (low, child) { return Math.max(low, lowestEdge(child)); }, lowest);
    }

    /**
     * The editor gives each window a fixed height, made for the fields and buttons of its old look. A window grows to its
     * content, and a small one also shrinks to it. Contents that fill their window (height: 100 %) stay as they are.
     */
    function fitToContent(dialogEl, width, height) {
        var content = dialogEl.firstElementChild;
        if (!content || /%/.test(content.style.height)) return;
        var style = getComputedStyle(dialogEl);
        var padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
        var lowest = Array.prototype.reduce.call(content.children, function (low, child) { return Math.max(low, lowestEdge(child)); }, 0);
        var wanted = Math.ceil(lowest - dialogEl.getBoundingClientRect().top + dialogEl.scrollTop + 22 - padding);
        var isSmall = width <= 440 && height <= 440;
        if (lowest && Math.abs(wanted - height) > 4 && (wanted > height || isSmall)) {
            dialogEl.style.height = Math.min(wanted, window.innerHeight - padding - 20) + 'px';
        }
        var over = Math.max(0, dialogEl.getBoundingClientRect().bottom + 10 - window.innerHeight);
        if (over) dialogEl.style.top = Math.max(0, dialogEl.offsetTop - over) + 'px';
        // The close button lies beside the window in the page, not in it.
        var close = dialogEl.nextElementSibling;
        if (close && close.classList.contains('geDialogClose')) {
            close.style.top = (dialogEl.offsetTop + 14) + 'px';
            close.style.left = (dialogEl.offsetLeft + dialogEl.offsetWidth - 22) + 'px';
        }
    }

    function observeNewDialogs() {
        var observer = new MutationObserver(function(mutations) {
            mutations.forEach(function(m) {
                m.addedNodes.forEach(function(node) {
                    if (node.nodeType !== 1) return;
                    if (node.classList && (node.classList.contains('geDialog') || node.classList.contains('mxWindow'))) {
                        makeResizable(node);
                    }
                    var children = node.querySelectorAll && node.querySelectorAll('.geDialog, .mxWindow');
                    if (children) {
                        for (var i = 0; i < children.length; i++) {
                            makeResizable(children[i]);
                        }
                    }
                });
            });
        });
        observer.observe(document.body, { childList: true, subtree: true });
    }

    function waitForEditor(callback) {
        var ui = window.App && (window.App._editorUi || window.App._instance);
        var EditorUi = window.EditorUi;
        if (EditorUi && ui && ui.actions) {
            callback(ui);
            return;
        }
        setTimeout(function() { waitForEditor(callback); }, 100);
    }

    waitForEditor(function(ui) {
        var origShowDialog = window.EditorUi.prototype.showDialog;
        if (origShowDialog) {
            window.EditorUi.prototype.showDialog = function(elt, w, h, modal, closable, onClose, noScroll, transparent, onResize, ignoreBgClick) {
                origShowDialog.apply(this, arguments);
                window.setTimeout(function() {
                    var dlg = this.dialog;
                    if (dlg && dlg.container) {
                        var wrapper = dlg.container;
                        while (wrapper && !wrapper.classList.contains('geDialog') && !wrapper.classList.contains('mxWindow')) {
                            wrapper = wrapper.parentElement;
                        }
                        if (wrapper) makeResizable(wrapper);
                        if (wrapper && wrapper.classList.contains('geDialog')) {
                            fitToContent(wrapper, w, h);
                            dlg.electrisimFit = function() { fitToContent(wrapper, w, h); };
                        }
                    }
                }.bind(this), 0);
            };
        }

        // The editor puts its height back when the browser window changes.
        window.addEventListener('resize', function() {
            window.setTimeout(function() {
                (ui.dialogs || []).forEach(function(dlg) { if (dlg.electrisimFit) dlg.electrisimFit(); });
            }, 0);
        });

        observeNewDialogs();

        var existing = document.querySelectorAll('.geDialog, .mxWindow');
        for (var i = 0; i < existing.length; i++) makeResizable(existing[i]);

        console.log('✅ Resizable Dialogs initialized');
    });
})();
