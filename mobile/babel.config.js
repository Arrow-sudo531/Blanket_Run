module.exports = (api) => {
  const test = api.env('test')
  return { presets: ['babel-preset-expo'], plugins: test ? [importToRequire] : [] }
}

/** Jest cannot load modules with `import()`. Builds keep it, and leave the unused sign-in service out. */
function importToRequire({ template }) {
  const load = template.expression('Promise.resolve().then(() => require(SOURCE))')
  return {
    visitor: {
      CallExpression(path) {
        if (path.node.callee.type === 'Import') path.replaceWith(load({ SOURCE: path.node.arguments[0] }))
      },
      ImportExpression(path) {
        path.replaceWith(load({ SOURCE: path.node.source }))
      },
    },
  }
}
