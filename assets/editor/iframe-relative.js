const svgEdit = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M11.5 2.5a1.414 1.414 0 012 2L5 13H3v-2L11.5 2.5z" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function ceBindRelatives(fields, send, ajaxUrl, nonce) {
    const relativeProtos = new Map();

    const updateWrapperState = (wrapper, hasItems) => {
        if (!wrapper) return;
        wrapper.classList.toggle("has-items", hasItems);
    };

    const stripEditorAttrs = (node) => {
        const attrs = ["data-ce-field", "data-ce-relative-field", "data-ce-default", "data-ce-ignore", "data-ce-section"];
        node.querySelectorAll(attrs.map((a) => "[" + a + "]").join(",")).forEach((el) => {
            attrs.forEach((a) => el.removeAttribute(a));
        });
    };

    const applyRelativeDataToNode = (node, data) => {
        node.querySelectorAll("[data-ce-field]").forEach((el) => {
            const key = el.dataset.ceField;
            const entry = data[key];
            if (!entry) return;
            ceApplyEntryToEl(el, entry);
        });

        node.querySelectorAll("ce-repeater").forEach((repeater) => {
            const repKey = ceRepeaterKey(repeater);
            const saved = data[repKey]?.items;
            if (!saved?.length) return;

            const orig = [...repeater.childNodes].filter((c) => c.nodeType === 1);
            if (!orig.length) return;

            orig.forEach((c) => c.remove());

            saved.forEach((snap) => {
                if (snap._deleted) return;
                const srcIdx = snap._cloned ? (snap._source_idx ?? 0) : parseInt(snap._idx ?? "0");
                const proto = orig[Math.min(srcIdx, orig.length - 1)] ?? orig[0];
                const node = proto.cloneNode(true);
                node.dataset.ceIdx = snap._idx;
                node.querySelectorAll("[data-ce-field]").forEach((el) => {
                    const entry = snap[el.dataset.ceField];
                    if (entry) ceApplyEntryToEl(el, entry);
                });
                stripEditorAttrs(node);
                repeater.appendChild(node);
            });
        });
    };

    const fetchAndApply = (ids, container) => {
        if (!ids?.length || !ajaxUrl || !nonce) return;
        const params = new URLSearchParams({ action: "ce_get_relative_data", nonce });
        ids.forEach((id) => params.append("ids[]", id));
        fetch(`${ajaxUrl}?${params}`)
            .then((r) => r.json())
            .then((res) => {
                if (!res.success) return;
                const dataMap = res.data;
                [...container.children]
                    .filter((c) => c.dataset.ceRelId)
                    .forEach((node) => {
                        const postId = node.dataset.ceRelId;
                        const data = dataMap[postId];
                        if (data) applyRelativeDataToNode(node, data);
                        node.querySelectorAll("ce-repeater").forEach((rep) => ceUpdateIndexes(rep));
                        stripEditorAttrs(node);
                    });
                send("resize", { height: document.documentElement.scrollHeight });
            });
    };

    const renderRelative = (container, ids) => {
        const relId = container.getAttribute("id") || "";
        const proto = relativeProtos.get(relId);
        const wrapper = container._ceWrapper;

        [...container.children].filter((c) => c.tagName.toLowerCase() !== "ce-relative-template").forEach((c) => c.remove());

        if (!ids?.length || !proto) {
            updateWrapperState(wrapper, false);
            return;
        }

        ids.forEach((id) => {
            const node = proto.cloneNode(true);
            node.dataset.ceRelId = id;
            container.appendChild(node);
        });

        updateWrapperState(wrapper, true);
        fetchAndApply(ids, container);
    };

    document.querySelectorAll("ce-relative").forEach((container) => {
        const postType = container.getAttribute("data-ce-post-type") || "";
        const relId = container.getAttribute("id") || "";
        const relKey = "relative_" + relId;
        const currentIds = fields[relKey]?.ids || [];

        const tmplEl = container.querySelector("ce-relative-template");
        if (tmplEl) {
            const protoChild = [...tmplEl.children][0] || null;
            if (protoChild) relativeProtos.set(relId, protoChild.cloneNode(true));
        }

        const wrapper = container.parentElement;
        container._ceWrapper = wrapper;

        if (wrapper && getComputedStyle(wrapper).position === "static") {
            wrapper.style.position = "relative";
        }

        const overlay = document.createElement("div");
        overlay.className = "ce-relative-edit-overlay";

        const btn = document.createElement("button");
        btn.className = "ce-relative-edit-btn";
        btn.innerHTML = svgEdit + " Выбрать";
        overlay.appendChild(btn);

        if (wrapper) {
            wrapper.appendChild(overlay);
        }

        if (wrapper) {
            wrapper.addEventListener("mouseenter", () => {
                if (!container._ceHasItems) return;
                overlay.style.display = "flex";
            });
            wrapper.addEventListener("mouseleave", (e) => {
                if (!overlay.contains(e.relatedTarget)) overlay.style.display = "none";
            });
        }
        overlay.addEventListener("mouseleave", (e) => {
            if (!wrapper?.contains(e.relatedTarget)) overlay.style.display = "none";
        });
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            overlay.style.display = "none";
            send("open-relative-modal", { relativeId: relId, postType, currentIds: fields[relKey]?.ids || [] });
        });

        const emptyState = document.createElement("div");
        emptyState.className = "ce-relative-empty-state";
        emptyState.innerHTML = svgEdit + " Выбрать записи";
        emptyState.addEventListener("click", () => {
            send("open-relative-modal", { relativeId: relId, postType, currentIds: fields[relKey]?.ids || [] });
        });
        container._ceEmptyState = emptyState;

        if (currentIds.length > 0) {
            container._ceHasItems = true;
            renderRelative(container, currentIds);
        } else {
            container._ceHasItems = false;
            container.appendChild(emptyState);
        }

        container._ceRenderRelative = (ids) => {
            fields[relKey] = { ids };
            if (!ids?.length) {
                container._ceHasItems = false;
                [...container.children].filter((c) => c.tagName.toLowerCase() !== "ce-relative-template").forEach((c) => c.remove());
                container.appendChild(emptyState);
            } else {
                container._ceHasItems = true;
                emptyState.remove();
                renderRelative(container, ids);
            }
        };
    });
}
