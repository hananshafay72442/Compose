import {Fragment, useLayoutEffect, useRef} from 'react';
import {equationRuns} from './equationText.js';
import {paintEquation} from './math.js';
import './equations.css';

export function Equation({equation}) {
  const ref = useRef(null);
  const {mode, source, display} = equation;
  useLayoutEffect(() => {
    paintEquation(ref.current, {mode, source, display});
  }, [mode, source, display]);
  return <span ref={ref}/>;
}

export default function MathText({text, renderText = value => value}) {
  return equationRuns([{text}]).map((run, i) => run.equation
    ? <Equation key={i} equation={run.equation}/>
    : <Fragment key={i}>{renderText(run.text)}</Fragment>);
}
