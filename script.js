const siteRoot = new URL('.', document.currentScript.src);

document.addEventListener('DOMContentLoaded', () => {
    prepareExternalLinks(document);
    setupNavigation();
    setupPublicationFilters();
    const downloadCV = document.getElementById('download-cv');
    downloadCV?.addEventListener('click', async () => {
        const status = document.querySelector('.cv-status');
        downloadCV.disabled = true;
        status.textContent = 'Preparing your PDF…';
        try {
            const { generateCV } = await import('./cv.js?v=1');
            await generateCV();
            status.textContent = '';
        } catch (error) {
            console.error('CV generation failed:', error);
            status.textContent = 'Unable to create the latest CV. Please check your connection and try again.';
        } finally {
            downloadCV.disabled = false;
        }
    });
    loadProfileInfo();
    loadPublications();
    loadTeaching();
    loadNews();
});

// Keep internal navigation, downloads and mail links in the current tab.
function prepareExternalLinks(container) {
    container.querySelectorAll('a[href]:not([download])').forEach(link => {
        if (['http:', 'https:'].includes(link.protocol) && link.origin !== location.origin) {
            link.target = '_blank';
            link.relList.add('noopener', 'noreferrer');
        }
    });
}

function setupNavigation() {
    const nav = document.querySelector('nav');
    const toggle = nav.querySelector('.nav-toggle');
    if (!toggle) {
        nav.querySelector('a.active')?.setAttribute('aria-current', 'page');
        return;
    }

    const links = [...nav.querySelectorAll('.nav-links a')];
    const sections = links.map(link => document.getElementById(link.hash.slice(1)));
    const compact = window.matchMedia('(max-width: 1050px)');

    function setOpen(open) {
        nav.classList.toggle('is-open', open);
        toggle.setAttribute('aria-expanded', String(open));
    }

    toggle.addEventListener('click', () => {
        const open = !nav.classList.contains('is-open');
        setOpen(open);
        // The first three links are already visible in the compact bar.
        if (open) links[3].focus({ preventScroll: true });
    });
    nav.addEventListener('click', event => {
        if (event.target.closest('a')) setOpen(false);
    });
    function closeOutside(event) {
        if (!nav.contains(event.target)) setOpen(false);
    }
    document.addEventListener('click', closeOutside);
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && nav.classList.contains('is-open')) {
            setOpen(false);
            toggle.focus({ preventScroll: true });
        }
    });
    compact.addEventListener('change', () => setOpen(false));

    // Leave scrolling and URL history to native anchors. Only track which section is in view.
    let active;
    function updateCurrent() {
        const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
        let index = 0;
        if (atBottom) {
            index = links.length - 1;
        } else {
            const cutoff = nav.offsetHeight + 40;
            sections.forEach((section, i) => {
                if (section.getBoundingClientRect().top <= cutoff) index = i;
            });
        }
        if (active === links[index]) return;
        active = links[index];
        links.forEach(link => {
            link.classList.toggle('active', link === active);
            if (link === active) link.setAttribute('aria-current', 'location');
            else link.removeAttribute('aria-current');
        });
    }
    window.addEventListener('scroll', updateCurrent, { passive: true });
    window.addEventListener('resize', updateCurrent);
    window.addEventListener('load', updateCurrent);
    updateCurrent();
}

function setupPublicationFilters() {
    const buttons = document.querySelectorAll('.filter-btn');
    buttons.forEach(button => {
        button.setAttribute('aria-pressed', String(button.classList.contains('active')));
        button.addEventListener('click', () => {
            buttons.forEach(other => {
                other.classList.toggle('active', other === button);
                other.setAttribute('aria-pressed', String(other === button));
            });
            applyPublicationFilter();
        });
    });
}

function applyPublicationFilter() {
    const filter = document.querySelector('.filter-btn.active')?.dataset.filter || 'all';
    document.querySelectorAll('.publication').forEach(pub => {
        pub.style.display = filter === 'all' || pub.classList.contains(filter) ? '' : 'none';
    });
}

function loadNews() {
    const onHomepage = document.getElementById('news-container');
    if (!onHomepage && !document.getElementById('all-news-container')) return;

    fetch(new URL('data/news.json', siteRoot))
        .then(response => response.json())
        .then(data => {
            if (onHomepage) renderNewsItems(data.slice(0, 8), 'news-container');
            else renderNewsItems(data, 'all-news-container');
        })
        .catch(error => console.error('Error loading news data:', error));
}

function loadProfileInfo() {
    const profile = document.querySelector('.profile-info');
    if (!profile) return;

    fetch(new URL('data/profile-info.json', siteRoot), { cache: 'no-cache' })
        .then(response => response.json())
        .then(data => {
            const name = document.createElement('h1');
            name.textContent = data.name;

            const subtitle = document.createElement('p');
            subtitle.className = 'subtitle';
            const position = document.createElement('span');
            position.className = 'position';
            position.textContent = data.position;
            const affiliation = document.createElement('a');
            affiliation.className = 'affiliation';
            affiliation.href = data.affiliationUrl;
            affiliation.textContent = data.affiliation;
            const field = document.createElement('span');
            field.className = 'field';
            field.textContent = data.field;
            subtitle.append(position, affiliation, field);

            const labels = {
                email: 'Email ' + data.name,
                googleScholar: 'Google Scholar',
                github: 'GitHub',
                researchgate: 'ResearchGate'
            };
            const contacts = document.createElement('div');
            contacts.className = 'contact-info';
            data.socialLinks.forEach(link => {
                const item = document.createElement('p');
                const anchor = document.createElement('a');
                anchor.href = new URL(link.url, siteRoot);
                anchor.title = link.label || labels[link.type] || link.type;
                anchor.setAttribute('aria-label', anchor.title);
                anchor.innerHTML = link.icon;
                const image = anchor.querySelector('img');
                if (image) image.src = new URL(image.getAttribute('src'), siteRoot);
                item.appendChild(anchor);
                contacts.appendChild(item);
            });
            profile.replaceChildren(name, subtitle, contacts);
            prepareExternalLinks(profile);

            const portrait = document.querySelector('.profile-image img');
            if (portrait && data.profileImage) {
                portrait.src = new URL(data.profileImage, siteRoot);
                portrait.alt = data.name;
            }
        })
        .catch(error => console.error('Error loading profile information:', error));
}

function loadPublications() {
    const publicationsList = document.querySelector('.publications-list');
    if (!publicationsList) return;

    // Clear existing publications
    publicationsList.innerHTML = '';

    // Always revalidate publication data so newly added papers appear immediately.
    fetch(new URL('data/publications.json', siteRoot), { cache: 'no-store' })
        .then(response => response.json())
        .then(publications => {
            const isAllPublicationsPage =
                document.getElementById('all-publications');

            const publicationsToShow = isAllPublicationsPage
                ? publications
                : publications.filter(pub => pub.featured === true);

            publicationsToShow.forEach(pub => {
                const pubElement = document.createElement('div');
                const classes = ['publication', pub.type];
                if (pub.isFirstAuthor) classes.push('first-author');
                if (pub.isCorrespondingAuthor) classes.push('corresponding-author');
                pubElement.className = classes.join(' ');

                // Create publication content container
                const contentElement = document.createElement('div');
                contentElement.className = 'pub-content';

                // Add title
                const titleElement = document.createElement('h3');
                titleElement.textContent = pub.title;
                contentElement.appendChild(titleElement);

                // Add authors
                const authorsElement = document.createElement('p');
                authorsElement.className = 'authors';
                authorsElement.innerHTML = pub.authors;
                contentElement.appendChild(authorsElement);

                // Add venue if it exists
                if (pub.venue) {
                    const venueElement = document.createElement('p');
                    venueElement.className = 'venue';
                    venueElement.textContent = pub.venue;
                    contentElement.appendChild(venueElement);
                }

                // Add tags
                const tagsContainer = document.createElement('div');
                tagsContainer.className = 'pub-tags';

                pub.tags.forEach(tag => {
                    if (tag.link) {
                        const tagLink = document.createElement('a');
                        tagLink.href = tag.link;
                        tagLink.className = `tag ${tag.class}`;
                        tagLink.textContent = tag.text;
                        tagsContainer.appendChild(tagLink);
                    } else {
                        const tagSpan = document.createElement('span');
                        tagSpan.className = `tag ${tag.class}`;
                        tagSpan.textContent = tag.text;
                        tagsContainer.appendChild(tagSpan);
                    }
                });

                contentElement.appendChild(tagsContainer);

                // Combine elements and add to publications list
                // Numbers are shown only on the complete publications page.
                if (isAllPublicationsPage) {
                    const numberElement = document.createElement('span');
                    numberElement.className = 'pub-number';
                    numberElement.textContent = pub.number;
                    pubElement.appendChild(numberElement);
                }
                pubElement.appendChild(contentElement);
                publicationsList.appendChild(pubElement);
            });
            prepareExternalLinks(publicationsList);
            applyPublicationFilter();
        })
        .catch(error => {
            console.error('Error loading publications data:', error);
        });
}

// Function to load teaching courses from JSON
function loadTeaching() {
    const homepageContainer = document.getElementById('teaching-container');
    const allTeachingContainer = document.getElementById('all-teaching-container');
    if (!homepageContainer && !allTeachingContainer) return;

    fetch(new URL('data/teaching.json', siteRoot))
        .then(response => response.json())
        .then(courses => {
            if (homepageContainer) {
                const limit = 5;
                renderTeachingRows(courses.slice(0, limit), homepageContainer);
                const viewAll = document.querySelector('#teaching .view-all-teaching');
                if (viewAll) viewAll.hidden = courses.length <= limit;
            }

            if (allTeachingContainer) {
                renderTeachingRows(courses, allTeachingContainer);
            }
        })
        .catch(error => {
            console.error('Error loading teaching data:', error);
        });
}

// Function to render teaching table rows
function renderTeachingRows(courses, container) {
    container.innerHTML = '';

    courses.forEach(course => {
        const row = document.createElement('tr');

        const courseCell = document.createElement('td');
        courseCell.textContent = course.course;

        const termCell = document.createElement('td');
        termCell.textContent = course.term;

        const audienceCell = document.createElement('td');
        audienceCell.textContent = course.audience;

        row.appendChild(courseCell);
        row.appendChild(termCell);
        row.appendChild(audienceCell);
        container.appendChild(row);
    });
}

// Function to render news items
function renderNewsItems(newsData, containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;

    // Clear any existing content
    container.innerHTML = '';

    // Add each news item to the container
    newsData.forEach(newsItem => {
        const newsElement = document.createElement('div');
        newsElement.className = 'news-item';

        // Create the date element
        const dateElement = document.createElement('div');
        dateElement.className = 'news-date';

        const dateHighlight = document.createElement('span');
        dateHighlight.className = 'year-highlight';
        dateHighlight.textContent = newsItem.date;
        dateElement.appendChild(dateHighlight);

        // Create the content element
        const contentElement = document.createElement('div');
        contentElement.className = 'news-content';

        // Create the title element
        const titleElement = document.createElement('h3');

        // Check if title contains HTML (like '<a href=')
        if (newsItem.title && newsItem.title.includes('<a href=')) {
            // Parse HTML in title
            titleElement.innerHTML = newsItem.title;
        } else {
            titleElement.textContent = newsItem.title;
        }

        contentElement.appendChild(titleElement);

        // Create the paragraph for content
        const paragraphElement = document.createElement('p');
        paragraphElement.innerHTML = newsItem.content;

        // Add links if provided in the links array format
        if (newsItem.links && newsItem.links.length > 0) {
            newsItem.links.forEach(link => {
                // Add a space if needed
                const space = document.createTextNode(' ');
                paragraphElement.appendChild(space);

                // Create link
                const linkElement = document.createElement('a');
                linkElement.href = link.url;
                linkElement.textContent = link.text;
                paragraphElement.appendChild(linkElement);
            });
        }

        // Check for old style link (backward compatibility)
        if (newsItem.link && newsItem.linkText) {
            const space = document.createTextNode(' ');
            paragraphElement.appendChild(space);

            const linkElement = document.createElement('a');
            linkElement.href = newsItem.link;
            linkElement.textContent = newsItem.linkText;
            paragraphElement.appendChild(linkElement);
        }

        contentElement.appendChild(paragraphElement);

        // Add date and content to the news item
        newsElement.appendChild(dateElement);
        newsElement.appendChild(contentElement);

        // Add the news item to the container
        container.appendChild(newsElement);
    });
    prepareExternalLinks(container);
}
