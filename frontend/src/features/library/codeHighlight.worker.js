import { refractor } from 'refractor/core';
import bash from 'refractor/bash';
import c from 'refractor/c';
import cpp from 'refractor/cpp';
import csharp from 'refractor/csharp';
import css from 'refractor/css';
import go from 'refractor/go';
import java from 'refractor/java';
import javascript from 'refractor/javascript';
import json from 'refractor/json';
import jsx from 'refractor/jsx';
import kotlin from 'refractor/kotlin';
import markup from 'refractor/markup';
import nasm from 'refractor/nasm';
import python from 'refractor/python';
import ruby from 'refractor/ruby';
import rust from 'refractor/rust';
import sql from 'refractor/sql';
import swift from 'refractor/swift';
import tsx from 'refractor/tsx';
import typescript from 'refractor/typescript';
import yaml from 'refractor/yaml';

const languages = new Map();
for (const [grammar, extensions] of [
    [bash, 'sh'], [c, 'c'], [cpp, 'cc cpp cxx h hh hpp hxx'], [csharp, 'cs'], [css, 'css'],
    [go, 'go'], [java, 'java'], [javascript, 'js mjs cjs'], [json, 'json'], [jsx, 'jsx'],
    [kotlin, 'kt kts'], [markup, 'html htm xml'], [nasm, 'asm s inc'], [python, 'py'],
    [ruby, 'rb'], [rust, 'rs'], [sql, 'sql'], [swift, 'swift'], [tsx, 'tsx'], [typescript, 'ts'], [yaml, 'yaml yml'],
]) {
    refractor.register(grammar);
    for (const extension of extensions.split(' ')) languages.set(extension, grammar.displayName);
}

self.onmessage = ({ data: { source, extension } }) => {
    const language = languages.get(extension);
    self.postMessage(language ? refractor.highlight(source, language).children : null);
};
