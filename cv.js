// Generate the CV locally. Only the library is cached; data is read on each download.
const site = 'https://jslu.tech/';
const ink = '#332634', berry = '#9e2d5a', muted = '#6d5b68';
let engine;

function loadScript(path) {
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = new URL(path, import.meta.url);
        script.onload = resolve;
        script.onerror = () => reject(new Error('Could not load ' + path));
        document.head.appendChild(script);
    });
}

function loadPDFEngine() {
    if (!engine) {
        engine = loadScript('assets/vendor/pdfmake/pdfmake.min.js')
            .then(() => loadScript('assets/vendor/pdfmake/vfs_fonts.js'))
            .then(() => window.pdfMake)
            .catch(error => {
                engine = null;
                throw error;
            });
    }
    return engine;
}

async function dataFile(name) {
    const url = new URL('data/' + name + '.json', import.meta.url);
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error('Could not load ' + name);
    return response.json();
}

function websiteDetails() {
    const texts = (root, selector) => Array.from(root.querySelectorAll(selector), el => el.textContent.trim());
    return {
        research: texts(document, '.research-area p:last-child').join(' '),
        experience: Array.from(document.querySelectorAll('.edu-text'), el => {
            const [role, place] = el.querySelector('h3').textContent.split(' · ');
            const [date, ...notes] = texts(el, 'p');
            return { date: date.replace('–', '-'), role, place, notes, degree: el.hasAttribute('data-degree') };
        }),
        grants: Array.from(document.querySelectorAll('.funding-item'), el => ({
            year: el.querySelector('.year-highlight').textContent,
            name: el.querySelector('h3').textContent,
            details: texts(el, 'p')
        })),
        journals: texts(document, '.service-list li')
    };
}

export async function generateCV() {
    const [pdf, profile, courses, papers] = await Promise.all([
        loadPDFEngine(), dataFile('profile-info'), dataFile('teaching'), dataFile('publications')
    ]);
    const template = document.createElement('template');
    function plain(value) {
        template.innerHTML = String(value || '');
        return template.content.textContent.trim();
    }
    const definition = buildCV({ profile, courses, papers, ...websiteDetails() }, plain);
    const blob = await new Promise(resolve => pdf.createPdf(definition).getBlob(resolve));
    const href = URL.createObjectURL(blob);
    const download = document.createElement('a');
    download.href = href;
    download.download = 'Jiashu-Lu-CV.pdf';
    document.body.appendChild(download);
    download.click();
    download.remove();
    setTimeout(() => URL.revokeObjectURL(href), 60000);
}

const rule = (width = .6, color = '#e7ccd6') => ({
    canvas: [{ type: 'line', x1: 0, y1: 0, x2: 503, y2: 0, lineWidth: width, lineColor: color }]
});
const heading = text => ({ text, color: berry, bold: true, fontSize: 15, margin: [0, 9, 0, 6] });
const row = (date, title, details = []) => ({
    unbreakable: true,
    margin: [0, 0, 0, 7],
    columns: [
        { text: date, width: 125, fontSize: 9.8, color: muted, bold: true },
        { stack: [{ text: title, bold: true, color: ink, fontSize: 11.2 }, ...details] }
    ]
});

function paperEntry(paper, name, plain) {
    const venue = plain(paper.venue);
    const year = venue.match(/\b(?:19|20)\d\d\b/)?.[0] || '';
    const link = paper.tags?.find(tag => /^https?:\/\//i.test(tag.link))?.link;
    const authors = plain(paper.authors).split(name);
    const authorLine = authors.flatMap((part, i) => i ? [{ text: name, bold: true }, part] : [part]);
    const nameOnly = venue.replace(/,?\s*(?:19|20)\d\d\.?$/, '').trim();
    const info = [{ text: nameOnly.toLowerCase() === 'preprint' ? 'Preprint' : nameOnly, italics: true, color: muted }];
    if (link) {
        const arxiv = link.match(/arxiv\.org\/abs\/([^?#]+)/i);
        info.push({ text: arxiv ? 'arXiv:' + arxiv[1] : 'View article', link, color: berry, bold: true, width: 'auto' });
    }
    return {
        unbreakable: true,
        margin: [0, 7, 0, 19],
        columns: [
            { text: year, width: 54, color: berry, bold: true, fontSize: 11 },
            { stack: [
                { text: plain(paper.title), fontSize: 12, bold: true, color: ink, link, lineHeight: 1.18 },
                { text: authorLine, margin: [0, 4, 0, 3] },
                { columns: info, columnGap: 9 }
            ] }
        ]
    };
}

// The same featured flag drives both lists; the active on-screen filter never alters this export.
export function buildCV({ profile, courses, papers, research, experience, grants, journals }, plain) {
    if (!Array.isArray(papers)) throw new TypeError('Invalid publication list');
    const links = Object.fromEntries(profile.socialLinks.map(s => [s.type, s.url]));
    const jobs = experience.filter(item => !item.degree);
    const degrees = experience.filter(item => item.degree);
    const content = [
        { columns: [
            { stack: [
                { text: profile.name, fontSize: 32, bold: true, color: ink },
                { text: profile.position, fontSize: 12, bold: true, color: ink },
                { text: profile.affiliation, link: profile.affiliationUrl }
            ] },
            { width: 'auto', alignment: 'right', color: berry, lineHeight: 1.45, margin: [0, 8, 0, 0], stack: [
                { text: links.email.replace('mailto:', ''), link: links.email },
                { text: 'jslu.tech', link: site },
                { text: 'Google Scholar', link: links.googleScholar }
            ] }
        ], margin: [0, 0, 0, 6] },
        heading('Research interests'), { text: research, lineHeight: 1.26 },
        heading('Appointments'),
        ...jobs.map(job => row(job.date, job.role, [job.place, ...job.notes])),
        heading('Education'),
        ...degrees.map(degree => row(degree.date, degree.role + ' in ' + degree.notes[0],
            [degree.place, ...degree.notes.slice(1)])),
        heading('Research funding'), ...grants.map(grant => {
            const [agency, project] = grant.details;
            const amount = project?.match(/ \((CNY [\d,]+)\)\.?$/);
            if (!amount) return row(grant.year, grant.name, grant.details);
            return row(grant.year, project.slice(0, amount.index), [agency, grant.name + '   |   ' + amount[1]]);
        }),
        heading('Teaching'), ...courses.map(course => row(course.term, course.course, [course.audience])),
        heading('Academic service'), row('Journal reviewer', journals[0], journals.slice(1).map(text => ({text, bold: true, fontSize: 11.2, color: ink})))
    ];
    const featured = papers.filter(p => p.featured === true);
    if (featured.length) {
        content.push(
            { text: 'Selected publications', pageBreak: 'before', color: ink, fontSize: 25, bold: true },
            { columns: [
                { text: '* Corresponding author', color: muted },
                { text: 'Full publication list at jslu.tech', alignment: 'right', color: berry, bold: true,
                    link: site + 'pages/all-publications.html' }
            ], margin: [0, 7, 0, 14] }
        );
        for (const [label, preprint] of [['Journal articles', false], ['Preprints', true]]) {
            const group = featured.filter(p => (p.type === 'preprint') === preprint);
            group.forEach((paper, i) => {
                const item = paperEntry(paper, profile.name, plain);
                content.push(i ? item : { unbreakable: true, stack: [heading(label), item] });
            });
        }
    } else {
        content.push({ text: 'Full publication list at jslu.tech', color: berry, link: site + 'pages/all-publications.html' });
    }
    return {
        info: { title: profile.name + ' | Curriculum Vitae', author: profile.name },
        pageSize: 'A4',
        pageMargins: [46, 72, 46, 65],
        defaultStyle: { fontSize: 10.7, lineHeight: 1.16, color: '#413746' },
        header: page => ({
            margin: [46, 32, 46, 0],
            stack: [rule(1.5, berry), {
                columns: [
                    { text: 'CURRICULUM VITAE', bold: true, color: berry, width: 'auto' },
                    { text: page === 1 ? profile.field : profile.name, alignment: 'right', color: muted }
                ], fontSize: 10, margin: [0, 9, 0, 0]
            }]
        }),
        footer: (page, count) => ({
            margin: [46, 9, 46, 0],
            stack: [rule(), {
                columns: [
                    { text: [{ text: profile.name + '     ', bold: true }, { text: 'jslu.tech', color: berry, link: site }] },
                    { text: page + '  /  ' + count, alignment: 'right', color: muted }
                ], fontSize: 9.7, margin: [0, 10, 0, 0]
            }]
        }),
        content
    };
}
