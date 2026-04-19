const fs = require('fs');

function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(function(file) {
    file = dir + '/' + file;
    const stat = fs.statSync(file);
    if (stat && stat.isDirectory()) { 
        if (!file.includes('node_modules') && !file.includes('.git') && !file.includes('fourmeme')) {
            results = results.concat(walk(file));
        }
    } else { 
        if (!file.includes('node_modules') && !file.includes('.git') && file.match(/\.(ts|tsx|js|jsx)$/)) {
            results.push(file);
        }
    }
  });
  return results;
}

const files = walk('./src');

files.forEach(file => {
    try {
        let content = fs.readFileSync(file, 'utf8');
        let initial = content;

        content = content.replace(/hashkey/gi, 'bnb');
        content = content.replace(/hsk/gi, 'bnb');
        content = content.replace(/xlayer/gi, 'bnb');
        content = content.replace(/x_layer/gi, 'bnb');
        content = content.replace(/x-layer/gi, 'bnb');
        content = content.replace(/okx/gi, 'bnb');

        if (content !== initial) {
            fs.writeFileSync(file, content);
        }
    } catch(e){}
});
