(() => {
    const IS_IFRAME = window.self !== window.top;
    IS_IFRAME ? initIframeEditor() : initParentEditor();
})();
