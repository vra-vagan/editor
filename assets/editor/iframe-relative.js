const svgEdit = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M11.5 2.5a1.414 1.414 0 012 2L5 13H3v-2L11.5 2.5z" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function ceBindRelatives(fields, send, ajaxUrl, nonce) {
    const relativeProtos = new Map();
    const tabsProtos = new Map();

    const applyRelativeDataToNode = (node, data) => {
        node.querySelectorAll("[data-ce-field]").forEach((el) => {
            const key = el.dataset.ceField;
            const entry = data[key];
            if (!entry) return;
            ceApplyEntryToEl(el, entry);
        });

        node.querySelectorAll("[data-ce-repeater]").forEach((repeater) => {
            const repKey = ceRepeaterKey(repeater);
            const saved = data[repKey]?.items;
            if (!saved?.length) return;

            const tmplEl = repeater.querySelector(":scope > [data-ce-repeater-template]");
            if (!tmplEl) return;

            const orig = ceRItems(repeater).map((c) => c.cloneNode(true));
            ceRItems(repeater).forEach((c) => c.remove());

            saved.forEach((snap) => {
                if (snap._deleted) return;
                const srcIdx = snap._cloned ? (snap._source_idx ?? 0) : parseInt(snap._idx ?? "0");
                const proto = orig[Math.min(srcIdx, orig.length - 1)] ?? orig[0];
                if (!proto) return;
                const node = proto.cloneNode(true);
                node.dataset.ceIdx = snap._idx;
                node.querySelectorAll("[data-ce-field]").forEach((el) => {
                    if (el.closest("[data-ce-repeater]") !== node.closest("[data-ce-repeater]")) return;
                    const entry = snap[el.dataset.ceField];
                    if (entry) ceApplyEntryToEl(el, entry);
                });
                // применяем вложенные repeater из снапшота item
                node.querySelectorAll("[data-ce-repeater]").forEach((nested) => {
                    const nk = ceRepeaterKey(nested);
                    const nestedData = snap[nk] ?? data[nk];
                    if (nestedData) ceApplyRepeaterFromSnap(nested, nestedData);
                });
                repeater.appendChild(node);
            });
        });
    };

    const fetchAndApply = (ids, contentTarget, tabsTarget = null) => {
        if (!ids?.length || !ajaxUrl || !nonce) return;
        const params = new URLSearchParams({ action: "ce_get_relative_data", nonce });
        ids.forEach((id) => params.append("ids[]", id));
        fetch(`${ajaxUrl}?${params}`)
            .then((r) => r.json())
            .then((res) => {
                if (!res.success) return;
                const dataMap = res.data;

                if (contentTarget) {
                    [...contentTarget.children]
                        .filter((c) => c.dataset.ceRelId)
                        .forEach((node) => {
                            const data = dataMap[node.dataset.ceRelId];
                            if (data) applyRelativeDataToNode(node, data);
                        });
                }

                if (tabsTarget) {
                    [...tabsTarget.children]
                        .filter((c) => c.dataset.ceRelId)
                        .forEach((node) => {
                            const data = dataMap[node.dataset.ceRelId];
                            if (data?._title) node.textContent = data._title;
                        });
                }

                send("resize", { height: document.documentElement.scrollHeight });
            });
    };

    const renderContent = (container, ids, prefetchedData = null) => {
        const relId = container.dataset.ceRelative;

        [...container.children]
            .filter((c) => !c.dataset.ceRelativeTemplate && !c.classList.contains("ce-edit-overlay") && !c.classList.contains("ce-empty-state"))
            .forEach((c) => c.remove());

        const proto = relativeProtos.get(relId);
        if (!ids?.length || !proto) return;

        ids.forEach((id) => {
            const node = proto.cloneNode(true);
            node.dataset.ceRelId = id;
            container.appendChild(node);
        });

        if (prefetchedData) {
            [...container.children]
                .filter((c) => c.dataset.ceRelId)
                .forEach((node) => {
                    const data = prefetchedData[node.dataset.ceRelId];
                    if (data) applyRelativeDataToNode(node, data);
                });
            send("resize", { height: document.body.scrollHeight });
        } else {
            fetchAndApply(ids, container, null);
        }
    };

    const renderTabs = (container, ids, prefetchedData = null) => {
        const relId = container.dataset.ceRelativeTabs;

        [...container.children].filter((c) => !c.dataset.ceRelativeTemplate).forEach((c) => c.remove());

        const proto = tabsProtos.get(relId);
        if (!ids?.length || !proto) return;

        ids.forEach((id) => {
            const node = proto.cloneNode(true);
            node.dataset.ceRelId = id;
            container.appendChild(node);
        });

        if (prefetchedData) {
            [...container.children]
                .filter((c) => c.dataset.ceRelId)
                .forEach((node) => {
                    const data = prefetchedData[node.dataset.ceRelId];
                    if (data?._title) node.textContent = data._title;
                });
        } else {
            fetchAndApply(ids, null, container);
        }
    };

    document.querySelectorAll("[data-ce-relative]").forEach((container) => {
        const relId = container.dataset.ceRelative;
        const postType = container.dataset.cePostType || "";
        const relKey = "relative_" + relId;
        const currentIds = fields[relKey]?.ids || [];

        const tmplEl = container.querySelector(":scope > [data-ce-relative-template]");
        if (tmplEl) {
            const protoChild = [...tmplEl.children][0] || null;
            if (protoChild) relativeProtos.set(relId, protoChild.cloneNode(true));
        }

        if (container.parentElement) container.parentElement.style.position = "relative";

        const overlay = document.createElement("div");
        overlay.className = "ce-edit-overlay";
        const btn = document.createElement("button");
        btn.className = "ce-edit-btn";
        btn.innerHTML = svgEdit + " Выбрать";
        overlay.appendChild(btn);
        container.parentElement?.appendChild(overlay);

        if (!currentIds.length) overlay.style.display = "none";

        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            send("open-relative-modal", { relativeId: relId, postType, currentIds: fields[relKey]?.ids || [] });
        });

        const emptyState = document.createElement("div");
        emptyState.className = "ce-empty-state";
        emptyState.innerHTML = svgEdit + " Выбрать записи";
        emptyState.addEventListener("click", () => {
            send("open-relative-modal", { relativeId: relId, postType, currentIds: fields[relKey]?.ids || [] });
        });
        container._ceEmptyState = emptyState;

        if (currentIds.length > 0) {
            renderContent(container, currentIds);
        } else {
            container.appendChild(emptyState);
        }

        container._ceRenderRelative = (ids, prefetchedData = null) => {
            fields[relKey] = { ids };
            emptyState.remove();
            if (!ids?.length) {
                if (tmplEl) tmplEl.style.display = "none";
                overlay.style.display = "none";
                renderContent(container, []);
                container.appendChild(emptyState);
            } else {
                if (tmplEl) tmplEl.style.display = "";
                overlay.style.display = "";
                renderContent(container, ids, prefetchedData);
            }

            const tabsContainer = document.querySelector(`[data-ce-relative-tabs="${relId}"]`);
            if (tabsContainer) renderTabs(tabsContainer, ids, prefetchedData);

            send("field-change", { fields });
        };
    });

    document.querySelectorAll("[data-ce-relative-tabs]").forEach((container) => {
        const relId = container.dataset.ceRelativeTabs;
        const relKey = "relative_" + relId;
        const currentIds = fields[relKey]?.ids || [];

        const tmplEl = container.querySelector(":scope > [data-ce-relative-template]");
        if (tmplEl) {
            const protoChild = [...tmplEl.children][0] || null;
            if (protoChild) tabsProtos.set(relId, protoChild.cloneNode(true));
        }

        if (currentIds.length > 0) {
            renderTabs(container, currentIds);
        }
    });
}
