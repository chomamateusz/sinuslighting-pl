#!/usr/bin/env node
require('dotenv').config();

const fs = require('fs').promises;
const fsSync = require('fs');
const path = require('path');
const axios = require('axios');
const Handlebars = require('handlebars');
const draftToHtml = require('draftjs-to-html');

// Configuration
const API_ACTIONS_URL = process.env.API_ACTIONS_URL;
const API_DOWNLOADER_URL = process.env.API_DOWNLOADER_URL;
const OUTPUT_DIR = path.join(__dirname, '..', 'static-site');
const VIEWS_DIR = path.join(__dirname, '..', 'views');
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

if (!API_ACTIONS_URL || !API_DOWNLOADER_URL) {
  console.error('ERROR: API_ACTIONS_URL and API_DOWNLOADER_URL environment variables are required');
  console.error('Make sure your .env file is configured correctly');
  process.exit(1);
}

// ============================================
// CMS DATA FETCHING
// ============================================

async function fetchCMSData(collection, options = {}) {
  const url = `${API_ACTIONS_URL}/${collection}`;
  console.log(`  Fetching: ${collection}...`);

  try {
    const response = await axios.get(url, {
      params: options.params
    });
    const data = response.data?.rows;
    return options.singleton ? data?.[0] : data;
  } catch (error) {
    console.error(`  ERROR fetching ${collection}:`, error.message);
    return null;
  }
}

async function fetchAllData() {
  console.log('\n[1/6] Fetching CMS data...');

  const settings = await fetchCMSData('settings', { singleton: true });
  const menu = await fetchCMSData('menu', { singleton: true });
  const gallery = await fetchCMSData('gallery', { singleton: true });
  const footerphotos = await fetchCMSData('footerphotos', { singleton: true });
  const pages = await fetchCMSData('pages', { params: { limit: 1000000000 } });

  console.log(`  Found ${pages?.length || 0} pages`);

  return { settings, menu, gallery, footerphotos, pages };
}

// ============================================
// IMAGE DOWNLOADING
// ============================================

function extractImageIds(data) {
  const ids = new Set();

  // Settings images
  if (data.settings?.img?._id) ids.add(data.settings.img._id);
  if (data.settings?.slider?._id) ids.add(data.settings.slider._id);
  if (data.settings?.['photo-map']?._id) ids.add(data.settings['photo-map']._id);

  // Gallery images
  data.gallery?.photos?.forEach(p => {
    if (p.img?._id) ids.add(p.img._id);
  });

  // Footer photos
  data.footerphotos?.photos?.forEach(p => {
    if (p.img?._id) ids.add(p.img._id);
  });

  // Page images
  data.pages?.forEach(page => {
    if (page.img?._id) ids.add(page.img._id);
  });

  return Array.from(ids);
}

async function downloadImages(imageIds) {
  console.log('\n[2/6] Downloading images...');
  const imagesDir = path.join(OUTPUT_DIR, 'images', 'cms');
  await fs.mkdir(imagesDir, { recursive: true });

  let downloaded = 0;
  let failed = 0;

  for (const id of imageIds) {
    const url = `${API_DOWNLOADER_URL}/photos/${id}`;
    const outputPath = path.join(imagesDir, id);

    try {
      const response = await axios.get(url, { responseType: 'arraybuffer' });
      await fs.writeFile(outputPath, response.data);
      downloaded++;
      process.stdout.write(`\r  Downloaded: ${downloaded}/${imageIds.length}`);
    } catch (err) {
      failed++;
      console.error(`\n  Failed to download ${id}: ${err.message}`);
    }
  }

  console.log(`\n  Complete: ${downloaded} downloaded, ${failed} failed`);
}

// ============================================
// STATIC ASSETS COPYING
// ============================================

async function copyDir(src, dest) {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });

  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      await copyDir(srcPath, destPath);
    } else {
      await fs.copyFile(srcPath, destPath);
    }
  }
}

async function copyStaticAssets() {
  console.log('\n[3/6] Copying static assets...');

  const dirs = ['css', 'js', 'images', 'fonts', 'favicons', 'logos'];

  for (const dir of dirs) {
    const srcDir = path.join(PUBLIC_DIR, dir);
    const destDir = path.join(OUTPUT_DIR, dir);

    if (fsSync.existsSync(srcDir)) {
      await copyDir(srcDir, destDir);
      console.log(`  Copied: ${dir}/`);
    }
  }
}

// ============================================
// HANDLEBARS SETUP
// ============================================

function registerHelpers() {
  // Image source - now points to local path
  Handlebars.registerHelper('imgSrc', (id) => `/images/cms/${id}`);
  Handlebars.registerHelper('fileSrc', (id) => `/files/cms/${id}`);

  // Conditional equality check
  Handlebars.registerHelper('ifCond', function(v1, v2, options) {
    if (v1 === v2) {
      return options.fn(this);
    }
    return options.inverse(this);
  });

  // Line breaks to <br>
  Handlebars.registerHelper('breaklines', (text) => {
    return text ? new Handlebars.SafeString(text.replace(/(\r\n|\n|\r)/gm, '<br />')) : '';
  });

  // Draft.js to HTML
  Handlebars.registerHelper('draftToHTML', (value) => {
    if (!value) return '';
    try {
      return new Handlebars.SafeString(draftToHtml(value));
    } catch (e) {
      return '';
    }
  });

  // Flex basis calculation
  Handlebars.registerHelper('flexBasisFromArrayLength', (arr) => {
    return (100 / arr.length) + '%';
  });

  // Even/odd helpers
  Handlebars.registerHelper('ifEven', function(conditional, options) {
    return conditional % 2 === 0 ? options.fn(this) : options.inverse(this);
  });

  Handlebars.registerHelper('ifNotEven', function(conditional, options) {
    return conditional % 2 !== 0 ? options.fn(this) : options.inverse(this);
  });
}

async function registerPartials() {
  console.log('\n[4/6] Setting up Handlebars...');

  const partialsDir = path.join(VIEWS_DIR, 'partials');
  const files = await fs.readdir(partialsDir);

  for (const file of files) {
    if (!file.endsWith('.handlebars')) continue;

    const name = path.basename(file, '.handlebars');

    // Skip newsletter partial
    if (name === 'newsletter') {
      console.log(`  Skipped: ${name} (removed)`);
      continue;
    }

    let content = await fs.readFile(path.join(partialsDir, file), 'utf-8');

    // Use modified contact partial (no form)
    if (name === 'contact') {
      content = getStaticContactPartial();
      console.log(`  Registered: ${name} (modified - no form)`);
    } else {
      console.log(`  Registered: ${name}`);
    }

    Handlebars.registerPartial(name, content);
  }
}

// Modified contact partial - form replaced with static contact details
function getStaticContactPartial() {
  return `<!-- *** CONTENT WRAP STARTS *** -->
<div class="artigo-content-wrap artigo-content-wrap--no-margin">
  {{> header text="Kontakt"}}

  <div id="contact" class="artigo-row-fw artigo-fw-no-padding">

    <div class="artigo-container">

      <div class="artigo-row">

        <div class="artigo-col-12">
          <h2> NASZE DANE KONTAKTOWE </h2>

          <div class="artigo-topmargin-10"></div>

          <div class="artigo-row">
            <div class="artigo-col-4">
              <div class="artigo-contact-with-large-icon">
                <div class="artigo-contact-icon-holder">
                  <i class="ti-location-pin"></i>
                </div>
                <div class="artigo-contact-text-holder">
                  <h6> ADRES </h6>
                  <!-- ========================================
                       EDITABLE: ADRES (Address)
                       Zmien adres ponizej. Uzyj <br /> dla nowej linii.
                       ======================================== -->
                  <p> {{{breaklines settings.address}}}</p>
                  <!-- ======== KONIEC: ADRES ======== -->
                </div>
              </div>
            </div>

            <div class="artigo-col-4">
              <div class="artigo-contact-with-large-icon">
                <div class="artigo-contact-icon-holder">
                  <i class="ti-tablet"></i>
                </div>
                <div class="artigo-contact-text-holder">
                  <h6> KONTAKT </h6>
                  <!-- ========================================
                       EDITABLE: TELEFON (Phone)
                       Zmien numer telefonu ponizej. Uzyj <br /> dla nowej linii.
                       ======================================== -->
                  <p> {{{breaklines settings.phone}}} </p>
                  <!-- ======== KONIEC: TELEFON ======== -->
                  <!-- ========================================
                       EDITABLE: EMAIL
                       Zmien adres email ponizej (w dwoch miejscach - href i tekst).
                       ======================================== -->
                  <p>
                    <a href="mailto:{{settings.email}}">{{settings.email}}</a>
                  </p>
                  <!-- ======== KONIEC: EMAIL ======== -->
                </div>
              </div>
            </div>

            <div class="artigo-col-4">
              <div class="artigo-contact-with-large-icon">
                <div class="artigo-contact-icon-holder">
                  <i class="ti-time"></i>
                </div>
                <div class="artigo-contact-text-holder">
                  <h6> GODZINY OTWARCIA </h6>
                  <!-- ========================================
                       EDITABLE: GODZINY OTWARCIA (Opening Hours)
                       Zmien godziny otwarcia ponizej. Uzyj <br /> dla nowej linii.
                       ======================================== -->
                  {{{breaklines settings.hours}}}
                  <!-- ======== KONIEC: GODZINY OTWARCIA ======== -->
                </div>
              </div>
            </div>
          </div>

        </div>

      </div>

    </div>
  </div>

  <div class="artigo-topmargin-60"></div>

</div>
<!-- *** CONTENT WRAP ENDS *** -->`;
}

// Modified index template - newsletter section removed
function getStaticIndexTemplate() {
  return `<!-- *** CONTENT WRAP STARTS *** -->
<div class="artigo-content-wrap">

  <!-- *** SLIDER WRAP STARTS *** -->
  <div class="artigo-slider-wrap">
    <div id="rev_slider_14_1_wrapper" class="rev_slider_wrapper fullwidthbanner-container" data-source="gallery"
      style="margin:0px auto;background:#000000;padding:0px;margin-top:0px;margin-bottom:0px;">
      <!-- START REVOLUTION SLIDER 5.4.7.4 fullwidth mode -->
      <div id="rev_slider_14_1" class="rev_slider fullwidthabanner" style="display:none;" data-version="5.4.7.4">
        <ul>

          {{>slide}}

        </ul>

      </div><!-- END REVOLUTION SLIDER -->
    </div>
  </div>
  <!-- *** SLIDER WRAP END *** -->

  <!-- *** SHOP INFO *** -->
  {{#if settings.cta}}
  <a target="_blank" href="{{settings.ctalink}}">
    <div class="shop-info">
      {{{settings.cta}}}
    </div>
  </a>
  {{/if}}
  <!-- *** SHOP INFO END *** -->

  <!-- *** MAIN CONTENT *** -->
  <div class="artigo-container artigo-container--main">

    {{> header text="O nas"}}

    <article id="about" class="artigo-blog-item artigo-blog-item--no-padding format-standard">

      <div class="entry-item-details">

        <div class="entry-content">
          {{{draftToHTML settings.about}}}
        </div>

      </div>
    </article>

    {{> header text="Zobacz nasz salon!"}}

    <article id="gallery" class="artigo-blog-item format-gallery">

      <div class="entry-item-details">
        <div class="entry-thumbnail">
          <div class="artigo-blog-item-slideshow-wrap">
            <div class="artigo-blog-item-slideshow">
              {{#each gallery.photos}}
              <img class="gallery__image" src="{{imgSrc img._id}}" alt="" title="">
              {{/each}}
            </div>
            <div class="artigo-blog-item-slideshow-nav">
              <a class="prev"> <span class="ti-shift-left-alt"></span> </a>
              <a class="next"> <span class="ti-shift-right-alt"></span> </a>
            </div>
          </div>
          <div class="posted-on">
            <p> Galeria zdjec </p>
          </div>
        </div>
    </article>

  </div>

  <!-- *** MAIN CONTENT ENDS *** -->

</div>
<!-- *** CONTENT WRAP ENDS *** -->`;
}

// Modified main layout - MailerLite scripts removed
async function getStaticMainLayout() {
  const layoutPath = path.join(VIEWS_DIR, 'layouts', 'main.handlebars');
  let layout = await fs.readFile(layoutPath, 'utf-8');

  // Remove MailerLite scripts (lines 145-155 in original)
  layout = layout.replace(
    /<script src="https:\/\/static\.mailerlite\.com\/js\/w\/webforms\.min\.js[^"]*"[^>]*><\/script>/g,
    '<!-- MailerLite removed -->'
  );
  layout = layout.replace(
    /<script>\s*function ml_webform_success_\d+\(\)[^<]*<\/script>/gs,
    '<!-- MailerLite success function removed -->'
  );

  return layout;
}

// ============================================
// HTML PAGE GENERATION
// ============================================

// Instruction block for editable sections
const EDITABLE_INSTRUCTIONS = `
<!--
================================================================================
    INSTRUKCJA EDYCJI / EDITING INSTRUCTIONS
================================================================================

    Ten plik HTML mozna edytowac bezposrednio na serwerze FTP.
    This HTML file can be edited directly on the FTP server.

    SEKCJE DO EDYCJI (szukaj "EDITABLE:" w kodzie):
    EDITABLE SECTIONS (search for "EDITABLE:" in the code):

    1. ADRES (Address)
       - Szukaj: "EDITABLE: ADRES"
       - Uzyj <br /> dla nowej linii

    2. TELEFON (Phone)
       - Szukaj: "EDITABLE: TELEFON"
       - Uzyj <br /> dla nowej linii

    3. EMAIL
       - Szukaj: "EDITABLE: EMAIL"
       - UWAGA: Zmien w DWOCH miejscach (href="mailto:..." i tekst)

    4. GODZINY OTWARCIA (Opening Hours)
       - Szukaj: "EDITABLE: GODZINY OTWARCIA"
       - Uzyj <br /> dla nowej linii

    PRZYKLAD / EXAMPLE:
    Poniedzialek - Piatek: 10:00 - 18:00<br />
    Sobota: 10:00 - 14:00<br />
    Niedziela: Zamkniete

    WAZNE / IMPORTANT:
    - NIE usuwaj znacznikow HTML (<p>, <br />, <a>, itp.)
    - NIE zmieniaj innych czesci pliku
    - Po edycji zapisz plik i odswiez strone w przegladarce

================================================================================
-->
`;

async function renderPage(templateName, data, outputPath, customTemplate = null) {
  // Get layout
  const layoutSrc = await getStaticMainLayout();

  // Get template
  let templateSrc;
  if (customTemplate) {
    templateSrc = customTemplate;
  } else {
    const templatePath = path.join(VIEWS_DIR, `${templateName}.handlebars`);
    templateSrc = await fs.readFile(templatePath, 'utf-8');
  }

  // Compile body template
  const bodyTemplate = Handlebars.compile(templateSrc);
  const body = bodyTemplate(data);

  // Compile layout with body
  const layoutTemplate = Handlebars.compile(layoutSrc);
  let html = layoutTemplate({ ...data, body });

  // Add editable instructions after <!doctype html>
  html = html.replace('<!doctype html>', '<!doctype html>' + EDITABLE_INSTRUCTIONS);

  // Ensure output directory exists
  await fs.mkdir(path.dirname(outputPath), { recursive: true });

  // Write HTML file
  await fs.writeFile(outputPath, html);
}

async function generatePages(data) {
  console.log('\n[5/6] Generating HTML pages...');

  const commonData = {
    settings: data.settings,
    menu: data.menu,
    footerphotos: data.footerphotos
  };

  // Generate index.html (with modified template - no newsletter)
  await renderPage('index', {
    ...commonData,
    gallery: data.gallery
  }, path.join(OUTPUT_DIR, 'index.html'), getStaticIndexTemplate());
  console.log('  Generated: index.html');

  // Generate 404.html
  await renderPage('404', commonData, path.join(OUTPUT_DIR, '404.html'));
  console.log('  Generated: 404.html');

  // Generate dynamic pages
  const pages = data.pages || [];
  for (const page of pages) {
    if (!page.slug) continue;

    await renderPage('page', {
      ...commonData,
      pageData: page
    }, path.join(OUTPUT_DIR, 'pages', page.slug, 'index.html'));
    console.log(`  Generated: pages/${page.slug}/index.html`);
  }
}

// ============================================
// MAIN BUILD FUNCTION
// ============================================

async function build() {
  console.log('========================================');
  console.log('  STATIC SITE GENERATOR');
  console.log('  sinuslighting.pl');
  console.log('========================================');

  const startTime = Date.now();

  // Step 0: Clean output directory
  console.log('\n[0/6] Cleaning output directory...');
  try {
    await fs.rm(OUTPUT_DIR, { recursive: true, force: true });
  } catch (e) {
    // Directory might not exist
  }
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  console.log(`  Output: ${OUTPUT_DIR}`);

  // Step 1: Fetch CMS data
  const data = await fetchAllData();

  if (!data.settings) {
    console.error('\nERROR: Failed to fetch settings from CMS. Aborting.');
    process.exit(1);
  }

  // Step 2: Download images
  const imageIds = extractImageIds(data);
  console.log(`  Found ${imageIds.length} images to download`);
  await downloadImages(imageIds);

  // Step 3: Copy static assets
  await copyStaticAssets();

  // Step 4: Setup Handlebars
  registerHelpers();
  await registerPartials();

  // Step 5: Generate HTML pages
  await generatePages(data);

  // Step 6: Summary
  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log('\n[6/6] Build complete!');
  console.log('========================================');
  console.log(`  Duration: ${duration}s`);
  console.log(`  Output: ${OUTPUT_DIR}`);
  console.log('========================================');
  console.log('\nTo preview the site locally:');
  console.log('  npx serve static-site');
  console.log('\nTo deploy, upload the static-site folder to your hosting provider.');
}

// Run build
build().catch(err => {
  console.error('\nBuild failed:', err);
  process.exit(1);
});
