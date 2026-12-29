// Resolve internal fragments separately from the dashboard's data placeholders.
export function compose(template, parts) {
  return template.replace(/<!--@(\w+)-->/g, (_, name) => parts[name].trimEnd());
}

export function fillDashboard(template, fill) {
  let out = template;
  for (const [k, v] of Object.entries(fill)) {
    const block = new RegExp('<!--\\{\\{' + k + '\\}\\}-->[\\s\\S]*?<!--/-->', 'g');
    out = out.replace(block, () => String(v));
    out = out.split('{{' + k + '}}').join(String(v));
  }
  return out.replace(/\{\{[a-zA-Z]+\}\}/g, '');
}
