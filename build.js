import { build, context } from 'esbuild'
import { readFileSync as read, writeFileSync as write, readdirSync, mkdirSync, cpSync } from 'node:fs'
const dev = process.argv.includes('--dev')
mkdirSync('dist', { recursive: true })
const licenses = ['three', '@fontsource-variable/manrope']
  .map((pkg) => read('node_modules/' + pkg + '/LICENSE', 'utf8'))
  .join('\n')
const html = read('src/template.html', 'utf8')
  .replace('</html>', '</html>\n<!--\n' + licenses + '\n-->')
  .replace('<!-- bundle -->', '<link rel="stylesheet" href="./app.css"><script src="./app.js"></script>')
write('dist/index.html', html)
cpSync('public', 'dist', { recursive: true })
const options = {
  entryPoints: ['src/main.js'],
  bundle: true,
  outfile: 'dist/app.js',
  loader: { '.woff2': 'dataurl' },
  minify: !dev,
}
if (dev) {
  const ctx = await context(options)
  await ctx.watch()
  await ctx.serve({ servedir: 'dist', host: '127.0.0.1', port: 5175 })
} else {
  await build(options)
  const maps = {}
  for (const name of readdirSync('public/textures')) {
    if (name.startsWith('.')) continue
    maps[name.replace(/^[28]k_/, '').split('.')[0]] =
      'data:image/' +
      (name.endsWith('png') ? 'png' : 'jpeg') +
      ';base64,' +
      read('public/textures/' + name).toString('base64')
  }
  write(
    'Astra.html',
    html.replace(
      /<link rel="stylesheet".+<\/script>/,
      () =>
        '<style>' +
        read('dist/app.css', 'utf8') +
        '</style><script>window.maps=' +
        JSON.stringify(maps) +
        ';' +
        read('dist/app.js', 'utf8') +
        '</script>',
    ),
  )
}
