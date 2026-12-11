// Repair only missing attribute separators. Quotes, comments and CDATA stay intact.
export function repairAttributeSpacing(text) {
  return String(text).replace(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<[A-Za-z_][\w:.-]*(?:[^"'<>]|"[^"]*"|'[^']*')*>/g, tag => {
    if (tag.startsWith('<!') || tag.startsWith('<?')) return tag;
    let quote=null, out='';
    for(let i=0;i<tag.length;i++) {
      const c=tag[i];out+=c;
      if(quote) { if(c===quote){quote=null;if(/^[A-Za-z_][\w:.-]*\s*=/.test(tag.slice(i+1)))out+=' ';} }
      else if(c==='"' || c==="'")quote=c;
    }
    return out;
  });
}


