// React 19 callback ref. Keep pointer activity off the conversation render path.
export function trackConversationScroll(list) {
    let timer;
    function reveal() {
        if (list.scrollHeight <= list.clientHeight) return;
        if (!timer) list.dataset.scrolling = '';
        clearTimeout(timer);
        timer = setTimeout(() => {
            delete list.dataset.scrolling;
            timer = null;
        }, 1500);
    }
    const events = ['pointerenter', 'pointermove', 'scroll', 'focusin'];
    for (const event of events) list.addEventListener(event, reveal, { passive: true });
    return () => {
        clearTimeout(timer);
        for (const event of events) list.removeEventListener(event, reveal);
        delete list.dataset.scrolling;
    };
}
