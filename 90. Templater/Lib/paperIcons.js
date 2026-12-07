/*
 * Paper buttons ("pills with icons"): gives every button in the vault a small
 * symbol from its label — + add/new, ✎ edit/change, ✕ remove, ✓ save/done/close,
 * ↻ refresh, ↺ reopen, → go/send, ↗ open, ≡ filter/choose — and marks remove/delete
 * buttons as red. paper.css draws the symbol (data-icon) and the colour (data-tone).
 *
 * Runs once per Obsidian session and watches for new buttons, so lists that
 * redraw keep their icons. Started by the main views and the startup script:
 *   new Function("app", await app.vault.adapter.read("90. Templater/Lib/paperIcons.js"))(app);
 */
if (window.__nbPaperIcons) return;

const RULES = [
    [/^(remove|delete|clear)\b/i, "✕", "danger"],
    [/^(close( active)? task)\b/i, "✓"],
    [/^(save|apply|done|mark done)\b/i, "✓"],
    [/^(refresh|↻)/i, "↻"],
    [/^reopen\b/i, "↺"],
    [/^(choose tasks|filter)\b/i, "≡"],
    [/^(edit|change|choose|rename)\b/i, "✎"],
    [/^(add|new|create|quick capture|note for a task|link task|event on a date)\b/i, "+"],
    [/^(send|route here|today's note|go to today|→)/i, "→"],
    [/^open\b/i, "↗"],
];
const SKIP = /^(cancel|show all|show fewer|show all \d+|open only|expand all|collapse all|expand|collapse|all|none|nothing to send|hide done|×|✕|✎|‹|›)/i;
const SELECTOR = "button.nb-b, button.button-default, .button-default button, button.ta-button, button.task-modal-button, .ib-tools button, .ib-actions button, .ib-bulk button";

function decorate(b) {
    if (b.dataset.icon !== undefined || b.closest(".nb-s, .nb-nav, .nb-day-nav")) return;
    const text = (b.textContent || "").trim();
    if (!text || text.length <= 2 || SKIP.test(text)) { b.dataset.icon = ""; return; }
    for (const [re, icon, tone] of RULES) {
        if (re.test(text)) {
            // drop a symbol already typed at the start of the label (e.g. "↻ Refresh", "→ Task")
            if (/^[↻→↗✓✕+]\s*/.test(text) && b.childNodes.length === 1 && b.firstChild.nodeType === 3) b.textContent = text.replace(/^[↻→↗✓✕+]\s*/, "");
            b.dataset.icon = icon;
            if (tone) b.dataset.tone = tone;
            return;
        }
    }
    b.dataset.icon = "";
}
const scan = root => root.querySelectorAll?.(SELECTOR).forEach(decorate);

scan(document.body);
const observer = new MutationObserver(list => {
    for (const m of list) {
        for (const n of m.addedNodes) {
            if (n.nodeType !== 1) continue;
            if (n.matches?.(SELECTOR)) decorate(n);
            scan(n);
        }
        if (m.type === "characterData" || (m.type === "childList" && m.target.matches?.(SELECTOR))) {
            const b = m.target.closest ? m.target.closest(SELECTOR) : m.target.parentElement?.closest(SELECTOR);
            if (b) { delete b.dataset.icon; delete b.dataset.tone; decorate(b); }
        }
    }
});
observer.observe(document.body, { childList: true, subtree: true });
window.__nbPaperIcons = observer;
