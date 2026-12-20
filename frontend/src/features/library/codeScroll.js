export function readCodeScroll(element) {
    const { fontSize, lineHeight } = getComputedStyle(element);
    const rowHeight = parseFloat(lineHeight);
    return {
        rows: element.scrollTop / rowHeight,
        ems: element.scrollLeft / parseFloat(fontSize),
        visibleRows: element.clientHeight / rowHeight,
    };
}

export function restoreCodeScroll(element, position) {
    const { fontSize, lineHeight } = getComputedStyle(element);
    element.scrollTop = position.rows * parseFloat(lineHeight);
    element.scrollLeft = position.ems * parseFloat(fontSize);
}
