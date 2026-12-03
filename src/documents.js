export const AuthorDocuments = (() => {
  const encoder = new TextEncoder();
  const xml = value => String(value ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;'}[c]));
  function header(size, signature) {
    const buffer = new ArrayBuffer(size);
    const view = new DataView(buffer);
    view.setUint32(0, signature, true);
    return {buffer, short: (at, value) => view.setUint16(at, value, true), long: (at, value) => view.setUint32(at, value, true)};
  }
  function crc32(bytes) {
    let crc = -1;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    return ~crc;
  }
  function zip(entries) {
    const files = [];
    const directory = [];
    let offset = 0;
    let indexSize = 0;
    for (const [path, content] of entries) {
      const name = encoder.encode(path);
      const bytes = encoder.encode(content);
      const crc = crc32(bytes);
      const local = header(30, 0x04034b50);
      local.short(4, 20); local.short(12, 33); local.long(14, crc);
      local.long(18, bytes.length); local.long(22, bytes.length); local.short(26, name.length);
      const central = header(46, 0x02014b50);
      central.short(4, 20); central.short(6, 20); central.short(14, 33); central.long(16, crc);
      central.long(20, bytes.length); central.long(24, bytes.length); central.short(28, name.length); central.long(42, offset);
      files.push(local.buffer, name, bytes);
      directory.push(central.buffer, name);
      offset += 30 + name.length + bytes.length;
      indexSize += 46 + name.length;
    }
    const end = header(22, 0x06054b50);
    end.short(8, entries.length); end.short(10, entries.length); end.long(12, indexSize); end.long(16, offset);
    return new Blob([...files, ...directory, end.buffer], {type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
  }
  function contract(article, author) {
    const paragraphs = ['Лицензионный договор · учебный образец', `Автор: ${author.surname} ${author.given}`, `Статья: ${article.title}`, `Номер заявки: ${article.id}`, `Дата: ${new Date(article.submittedAt || Date.now()).toLocaleDateString('ru-RU')}`, 'Учебный документ для демонстрации скачивания и загрузки. Юридической силы не имеет.', 'Подпись автора: __________________'];
    const body = paragraphs.map(line => `<w:p><w:r><w:t>${xml(line)}</w:t></w:r></w:p>`).join('');
    return zip([
      ['[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
      ['_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
      ['word/document.xml',`<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`]
    ]);
  }
  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function articleXml(article) {
    const lists = [['ru', 'keywords', 'references'], ['en', 'keywordsEn', 'referencesEn']];
    const keywords = lists.map(([lang, key]) => `<kwd-group xml:lang="${lang}">${article[key].split(',').map(word => `<kwd>${xml(word.trim())}</kwd>`).join('')}</kwd-group>`).join('');
    const references = lists.map(([lang, , key]) => `<ref-list xml:lang="${lang}">${article[key].split(/\r?\n/).filter(line => line.trim()).map(line => `<ref><mixed-citation>${xml(line)}</mixed-citation></ref>`).join('')}</ref-list>`).join('');
    const authors = article.authors.map(author => {
      const name = `<name xml:lang="ru"><surname>${xml(author.surname)}</surname><given-names>${xml(author.given)}</given-names></name>`;
      const names = author.surnameEn?.trim() && author.givenEn?.trim()
        ? `<name-alternatives>${name}<name xml:lang="en"><surname>${xml(author.surnameEn)}</surname><given-names>${xml(author.givenEn)}</given-names></name></name-alternatives>`
        : name;
      const affiliations = (author.affiliations || []).map(company => `<aff>${xml(company.organization)} / ${xml(company.organizationEn)}, ${xml(company.city)}, ${xml(company.country)}</aff>`).join('');
      return `<contrib contrib-type="author">${names}<email>${xml(author.email)}</email>${affiliations}</contrib>`;
    }).join('');
    return `<?xml version="1.0" encoding="UTF-8"?>
<article dtd-version="1.3" article-type="research-article" xml:lang="ru">
  <front><journal-meta><journal-title-group><journal-title>НИР</journal-title></journal-title-group></journal-meta>
    <article-meta><article-id pub-id-type="publisher-id">${xml(article.id)}</article-id>
      <title-group><article-title>${xml(article.title)}</article-title><trans-title-group xml:lang="en"><trans-title>${xml(article.titleEn)}</trans-title></trans-title-group></title-group>
      <contrib-group>${authors}</contrib-group><abstract><p>${xml(article.abstract)}</p></abstract><trans-abstract xml:lang="en"><p>${xml(article.abstractEn)}</p></trans-abstract>${keywords}
    </article-meta></front><back>${references}</back>
</article>`;
  }
  return {contract, download, articleXml};
})();
