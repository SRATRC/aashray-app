// Test builds only. Marks every function of the app when it runs, so the checks know which code each test really used
// and which buttons no test has ever pressed.
const path = require('path');

const RUNS_ON_UI_THREAD = /^(use(Animated|Derived|Frame|Worklet|KeyboardHandler|ReanimatedKeyboard|AnimatedGesture)\w*|scheduleOnUI|runOnUI|with(Timing|Spring|Delay|Repeat|Sequence|Decay))$/;

/** A name a person recognises: the function's own name, the property or button it belongs to, or its line. */
function nameOf(fn) {
  const { node, parentPath: up } = fn;
  if (node.id) return node.id.name;
  if (node.key) return node.key.name || node.key.value;
  if (up?.isVariableDeclarator() && up.node.id.name) return up.node.id.name;
  if (up?.isAssignmentExpression() && up.node.left.property) return up.node.left.property.name;
  if (up?.isObjectProperty()) return `${up.node.key.name || up.node.key.value} line ${node.loc?.start.line}`;
  if (up?.isJSXExpressionContainer() && up.parentPath.isJSXAttribute()) return `${up.parent.name.name} line ${node.loc?.start.line}`;
  if (up?.isCallExpression()) {
    const outer = up.parentPath;
    const called = up.node.callee.name || up.node.callee.property?.name;
    if (outer.isVariableDeclarator() && outer.node.id.name) return outer.node.id.name;
    return `${called || 'call'} line ${node.loc?.start.line}`;
  }
  return `line ${node.loc?.start.line}`;
}

function onUiThread(fn) {
  for (let p = fn; p; p = p.parentPath) {
    if (p.isFunction() && p.node.body.directives?.some((d) => d.value.value === 'worklet')) return true;
    const call = p.isFunction() && p.parentPath?.isCallExpression() && p.parentPath.node.callee;
    if (call && RUNS_ON_UI_THREAD.test(call.name || call.property?.name || '')) return true;
    if (call && call.type === 'MemberExpression' && /^on(Begin|Start|Update|End|Finalize|Change|TouchesDown|TouchesMove|TouchesUp)$/.test(call.property.name || '')) return true;
  }
  return false;
}

module.exports = function ({ types: t }) {
  return {
    name: 'e2e-hits',
    visitor: {
      Program(program, state) {
        const file = path.relative(state.opts.root, state.filename || state.file.opts.filename).split(path.sep).join('/');
        program.traverse({
          Function(fn) {
            if (!fn.node.loc || onUiThread(fn)) return;
            const id = `${file}#${nameOf(fn)}`;
            state.opts.found?.push(id);
            if (state.opts.listOnly) return;
            const mark = t.identifier('globalThis');
            const hit = t.optionalCallExpression(t.optionalMemberExpression(mark, t.identifier('__hit'), false, true), [t.stringLiteral(id)], true);
            if (fn.node.body.type !== 'BlockStatement') fn.node.body = t.blockStatement([t.returnStatement(fn.node.body)]);
            fn.node.body.body.unshift(t.expressionStatement(hit));
          }
        });
      }
    }
  };
};
module.exports.nameOf = nameOf;
module.exports.onUiThread = onUiThread;
