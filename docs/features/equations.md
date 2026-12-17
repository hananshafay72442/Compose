# Equations in Compose

In Video Workbench, write a note, question or reply. In a Live Document, click a paragraph, heading, list or table cell. Use **∑ Equation** or press **Alt + =**. On desktop the shortcut opens a small input beside the cursor. Its arrow opens the full editor.

1. Type `a/2` and press **Space** to insert a stacked fraction. Use **Shift + Space** to keep a space while typing a longer expression.
2. For LaTeX, choose **LaTeX**, type or paste the source and press **Enter**. Compose recognizes common LaTeX commands and whole formulas wrapped in `$…$`, `$$…$$`, `\(…\)` and `\[…\]`.
3. Choose **Display** to center the formula on its own line. Leave it off for inline math.
4. Choose a structure, fill the selected box, then use **Tab** to move to the next box. A selected expression can fill the first box. **Symbols** includes Greek letters, arrows, relations and operators. **Formulas** contains six editable examples.
5. Click an inserted equation to edit or remove it. For a posted note or reply, choose **Edit** or **Edit reply** first. **Esc** discards the open draft.

Select existing text and press **Alt + =** to use it as the source. **Ctrl + =** confirms the expression in the editor. With the caret beside a formula, **Ctrl + Shift + =** opens its linear source. Plain text such as URLs, prices and dates stays as written. Both input modes support **Enter** to finish.

## Examples

| Result | UnicodeMath | LaTeX |
| --- | --- | --- |
| Grouped fraction | `a/(b+c)` | `\frac{a}{b+c}` |
| Scripts | `x_i^2` | `x_{i}^{2}` |
| Fifth root | `\sqrt(5&a^2)` | `\sqrt[5]{a^2}` |
| Vector | `(abc)\vec` | `\vec{abc}` |
| Sum | `\sum_(i=1)^n i` | `\sum_{i=1}^n i` |
| Integral | `\int_0^1 x^2 dx` | `\int_0^1 x^2\,dx` |
| Matrix | `[\matrix(a&b@c&d)]` | `\begin{bmatrix}a&b\\c&d\end{bmatrix}` |
| Aligned equations | `\eqarray(x&=2@y&=3)` | `\begin{aligned}x&=2\\y&=3\end{aligned}` |

## Storage, sharing and export

Each equation retains its original expression and input language. The note or live document stores plain text. Compose builds MathML locally in the browser using [UnicodeMathML](https://github.com/MurrayIII/UnicodeMathML) and [Temml](https://temml.org/docs/en/support_table). The browser uses Cambria Math when installed and the bundled STIX Two Math font otherwise. Each equation can contain up to 2,048 characters, within the usual note and document size limits.

Live document edits follow the shared text as collaborators type. An overlapping edit detected before insertion prompts you to reopen the current expression. Equations also appear in history previews and print/PDF output. The browser converts supported expressions in a Word download to native Office Math using [mathml2omml-plus](https://github.com/lofcz/mathml2omml). If conversion fails, the download keeps the source.

## Word reference and scope

Microsoft documents [linear input, shortcuts and automatic conversion](https://support.microsoft.com/en-gb/word/linear-format-equations-using-unicodemath-and-latex-in-word), [Math AutoCorrect](https://support.microsoft.com/en-us/accessibility/word/quick-start-guide-to-math-autocorrect-commands-and-symbols), [structure placeholders, equation galleries and handwriting](https://support.microsoft.com/en-gb/word/training/write-an-equation-or-formula), and [LaTeX import, export and limitations](https://learn.microsoft.com/en-us/office/math/latex).

Compose supports keyboard input, a typeset preview, reusable built-in formulas and editable templates. The mode buttons select how to interpret the current source. They do not translate an arbitrary formula between languages. Some Word commands, custom macros, handwritten ink recognition and personal Word galleries are unavailable. Use standard math-mode LaTeX for portability.
