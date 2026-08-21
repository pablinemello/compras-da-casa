# Ebook — "Laços Que Prendem, Amor Que Liberta"

Material de apoio para o conteúdo viral sobre laços espirituais em relações
sexuais fora do casamento. Serve como isca digital: quem manda "ebook" no
direct recebe este PDF.

## Arquivos

- `Lacos-Que-Prendem-Amor-Que-Liberta.pdf` — ebook final, pronto para envio.
- `ebook.html` — fonte editável (texto e estilo). Gera o PDF via Playwright/Chromium.

## Conteúdo

12 capítulos: da explicação bíblica de "uma só carne", passando pelos sinais
de um laço espiritual, o passo a passo prático de rompimento (com orações
de confissão, renúncia e limpeza), até um plano de 21 dias para consolidar
o recomeço.

## Como gerar o PDF novamente após editar `ebook.html`

```bash
npm install playwright   # numa pasta separada, fora do repo
node -e "
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' });
  const page = await browser.newPage();
  await page.goto('file://' + require('path').resolve('ebook.html'), { waitUntil: 'networkidle' });
  await page.pdf({ path: 'Lacos-Que-Prendem-Amor-Que-Liberta.pdf', format: 'A4', printBackground: true, margin: { top: '0mm', bottom: '0mm', left: '0mm', right: '0mm' } });
  await browser.close();
})();
"
```
