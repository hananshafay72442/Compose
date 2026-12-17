import AddIcon from '../../components/icons/AddIcon';

const paths = {
 equation:<path d="M19 7V4H5l8 8-8 8h14v-3"/>,

 document:<><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></>,
 back:<path d="m14 6-6 6 6 6"/>, down:<path d="m7 10 5 5 5-5"/>,
 undo:<><path d="m8 5-5 5 5 5"/><path d="M3 10h10a7 7 0 0 1 7 7"/></>, redo:<><path d="m16 5 5 5-5 5"/><path d="M21 10H11a7 7 0 0 0-7 7"/></>,
 comment:<path d="M4 4h16v12H9l-5 4V4Zm4 5h8m-8 3h5"/>, outline:<path d="M8 5h13M8 12h13M8 19h13M3 5h.01M3 12h.01M3 19h.01"/>,
 history:<><path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/><path d="M12 7v5l3 2"/></>, download:<path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/>,
 share:<><path d="M8 8h11v13H3V8h5M12 14V2m-4 4 4-4 4 4"/></>, check:<path d="m5 12 4 4L19 6"/>,
 more:<><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,
 edit:<path d="m15 3 6 6L8 22H2v-6L15 3Zm-1 2 6 6"/>, search:<><circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/></>,
 paragraph:<path d="M14 21V3h-4a5 5 0 0 0 0 10h4m4-10v18M7 3h14"/>, heading:<path d="M5 4v16M19 4v16M5 12h14"/>,
 bold:<><path d="M6 4h7a4 4 0 0 1 0 8H6V4Zm0 8h8a4 4 0 0 1 0 8H6v-8Z"/></>,
 italic:<path d="M11 4h8M5 20h8M15 4 9 20"/>,underline:<path d="M6 4v8a6 6 0 0 0 12 0V4M4 21h16"/>,
 left:<path d="M4 5h16M4 10h10M4 15h16M4 20h10"/>,center:<path d="M4 5h16M7 10h10M4 15h16M7 20h10"/>,
 right:<path d="M4 5h16M10 10h10M4 15h16M10 20h10"/>,justify:<path d="M4 5h16M4 10h16M4 15h16M4 20h16"/>,
 list:<path d="M8 5h13M8 12h13M8 19h13M3 5h.01M3 12h.01M3 19h.01"/>,table:<><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M10 4v16"/></>,
 link:<><path d="m9 15 6-6M8 17l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2-1 1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0"/></>,
 copy:<><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V3H3v13h5"/></>, trash:<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>,
 close:<path d="m6 6 12 12M6 18 18 6"/>, print:<><path d="M7 8V3h10v5M7 17H3V8h18v9h-4M7 14h10v7H7Z"/><path d="M17 11h.01"/></>,
};
export default function DocumentIcon({name='document'}) {
 if (name === 'plus') return <AddIcon />;
 return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{paths[name] || paths.document}</svg>;
}
