// Rules for mistakes this app has really shipped. Each message says what to do instead.
const nameOf = (n) => (n?.type === 'ChainExpression' ? nameOf(n.expression) : n?.type === 'MemberExpression' ? (n.computed ? n.property.value : n.property.name) : n?.type === 'Identifier' ? n.name : null);
const isFunction = (n) => !n || /Function|Identifier|MemberExpression|CallExpression|LogicalExpression|ConditionalExpression/.test(n.type);

module.exports = {
  rules: {
    // The phone's clock follows the member. In America the day, and the 11 o'clock meal limit, are different from India's.
    'india-date': {
      create(ctx) {
        const now = (n) => n?.type === 'CallExpression' && nameOf(n.callee) === 'moment' && (!n.arguments.length || (n.arguments[0].type === 'NewExpression' && !n.arguments[0].arguments.length));
        const say = (node) => ctx.report({ node, message: "This is the phone's day or hour, which differs from India's for members abroad. Start from moment().utcOffset('+05:30')." });
        return {
          CallExpression(n) {
            if (n.callee.type !== 'MemberExpression') return;
            const what = nameOf(n.callee);
            let from = n.callee.object;
            while (from?.type === 'CallExpression' && from.callee.type === 'MemberExpression' && /^(add|subtract|startOf|endOf)$/.test(nameOf(from.callee))) from = from.callee.object;
            if (/^(format|hour|hours)$/.test(what) && now(from) && !(what === 'format' && n.arguments[0]?.value !== 'YYYY-MM-DD')) say(n);
            if (/^(slice|split|substring)$/.test(what) && n.callee.object.type === 'CallExpression' && nameOf(n.callee.object.callee) === 'toISOString') say(n);
          }
        };
      }
    },
    // (method, address, params, body, onSuccess, onFinally, onError, showToast): a mixed-up order fails without a word.
    'api-call-order': {
      create: (ctx) => ({
        CallExpression(n) {
          if (nameOf(n.callee) !== 'handleAPICall') return;
          const [method, address, , , ...callbacks] = n.arguments;
          const say = (node, message) => ctx.report({ node: node || n, message });
          if (method?.type === 'Literal' && !/^(GET|POST|PUT|PATCH|DELETE)$/.test(method.value)) say(method, 'The first value is the method: GET, POST, PUT, PATCH or DELETE.');
          if (address?.type === 'Literal' && !String(address.value).startsWith('/')) say(address, 'The address starts with a slash.');
          for (const c of callbacks.slice(0, 3)) if (!isFunction(c)) say(c, 'Values 5, 6 and 7 are functions: onSuccess, onFinally, onError.');
        }
      })
    },
    // A failed call is only visible when the error is handled or the toast stays on.
    'show-failures': {
      create: (ctx) => ({
        CallExpression(n) {
          if (nameOf(n.callee) !== 'handleAPICall') return;
          const [, , , , , , onError, toast] = n.arguments;
          const nothing = !onError || onError.name === 'undefined' || onError.value === null || (/Function/.test(onError.type) && onError.body.type === 'BlockStatement' && !onError.body.body.length);
          if (toast?.value === false && nothing) ctx.report({ node: n, message: 'When this fails, nobody sees it: the toast is off and the error is not handled.' });
        }
      })
    },
    'no-fixed-server': {
      create: (ctx) => {
        const check = (node, text) => /https?:\/\/[^/'"]*(aashray|onrender)[^/'"]*\/api/.test(text) && ctx.report({ node, message: 'A fixed server address ignores the test and development servers. Use BASE_URL.' });
        return { Literal: (n) => check(n, String(n.value)), TemplateElement: (n) => check(n, n.value.raw) };
      }
    },
    // Since Expo 56 this import crashes the screen.
    'focus-from-router': {
      create: (ctx) => ({
        ImportDeclaration(n) {
          if (/^@react-navigation\//.test(n.source.value)) ctx.report({ node: n, message: `Import this from 'expo-router'; '${n.source.value}' is a second copy and crashes the screen.` });
        }
      })
    }
  }
};
