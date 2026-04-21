/* === admin.js — ЛОГИКА АДМИН-ПАНЕЛИ === */
let categories = [], products = [], imagesMap = {};
let currentPage = 1, perPage = 10, totalPages = 1, filteredProducts = [];
let currentProductId = null, currentImages = [], currentEditImageId = null;
let visualFolders = JSON.parse(localStorage.getItem('admin_cat_folders') || '{}');

const ICON = {
    folder: '<svg class="icon"><path d="M3 6a2 2 0 012-2h4l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V6z"/></svg>',
    file: '<svg class="icon"><path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>',
    trash: '<svg class="icon"><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>',
    edit: '<svg class="icon"><path d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>',
    image: '<svg class="icon"><path d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>',
    chevron: '<svg class="icon tree-toggle"><path d="M9 5l7 7-7 7"/></svg>',
    star: '<svg class="icon"><path d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"/></svg>'
};

function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}

function autoSlug() {
    const map = {'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'yo','ж':'zh','з':'z','и':'i','й':'y','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'h','ц':'ts','ч':'ch','ш':'sh','щ':'sch','ъ':'','ы':'y','ь':'','э':'e','ю':'yu','я':'ya'};
    let s = document.getElementById('pName').value.toLowerCase().replace(/[^a-zа-яё0-9]/gi, '').split('').map(c => map[c] || c).join('');
    document.getElementById('pSlug').value = s.replace(/[^a-z0-9]/g, '').replace(/\+/g, '_');
}

function showToast(msg, isError = false) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.className = `toast ${isError ? 'error' : ''} show`;
    setTimeout(() => t.classList.remove('show'), 3000);
}

async function loadData() {
    try {
        const [cRes, pRes] = await Promise.all([fetch('/api/categories'), fetch('/api/products')]);
        if (!cRes.ok || !pRes.ok) throw new Error('Ошибка загрузки данных');
        categories = await cRes.json();
        products = await pRes.json();
        const imgPromises = products.map(p => fetch(`/api/products/${p.id}/images`).then(r=>r.json()).catch(()=>[]));
        const allImages = await Promise.all(imgPromises);
        products.forEach((p, i) => imagesMap[p.id] = allImages[i]);
        renderCatSelects();
        renderCategoryTree();
        filterProducts();
        showToast('Данные загружены');
    } catch (e) {
        console.error(e);
        showToast('Не удалось загрузить данные', true);
    }
}

function switchTab(tabName) {
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    const tab = document.getElementById('tab-' + tabName);
    if (tab) tab.classList.add('active');
    const btnMap = { products: 'tabBtnProducts', categories: 'tabBtnCategories', sql: 'tabBtnSql' };
    const btn = document.getElementById(btnMap[tabName]);
    if (btn) btn.classList.add('active');
}

function renderCatSelects() {
    const opts = categories.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('');
    const pCat = document.getElementById('pCatSelect');
    const pFilter = document.getElementById('pFilterCat');
    if (pCat) pCat.innerHTML = '<option value="">Без категории</option>' + opts;
    if (pFilter) pFilter.innerHTML = '<option value="all">Все</option>' + opts;
}

function renderCategoryTree() {
    const container = document.getElementById('categoryTreeContainer');
    if (!container) return;
    const groups = { root: [] };
    categories.forEach(cat => {
        const folder = visualFolders[cat.id]?.trim();
        if (folder) { if (!groups[folder]) groups[folder] = []; groups[folder].push(cat); }
        else groups.root.push(cat);
    });
    let html = '';
    Object.keys(groups).sort().forEach(key => {
        if (key === 'root' || !groups[key].length) return;
        html += `<div class="tree-folder"> <div class="tree-folder-header" onclick="toggleFolder(this)"> ${ICON.chevron.replace('tree-toggle', 'tree-toggle open')} ${ICON.folder} <span class="folder-name">${escapeHtml(key)}</span> <span class="folder-count">(${groups[key].length})</span> </div> <div class="tree-category-list">${groups[key].map(c => renderCategoryItem(c)).join('')}</div> </div>`;
    });
    if (groups.root.length) {
        html += `<div class="tree-root-section"><div class="tree-root-title">Без папки</div><div class="tree-category-list">${groups.root.map(c => renderCategoryItem(c)).join('')}</div></div>`;
    }
    container.innerHTML = html || '<div class="empty-state">Нет категорий</div>';
}

function renderCategoryItem(cat) {
    const folder = visualFolders[cat.id] || '';
    return `<div class="tree-item" data-id="${cat.id}"> ${ICON.file} <span class="cat-id-badge">ID:${cat.id}</span> <input class="tree-input" value="${escapeHtml(cat.name)}" onchange="updateCategory(${cat.id}, 'name', this.value)" placeholder="Название"> <input class="tree-input folder-input" value="${escapeHtml(folder)}" onchange="setCategoryFolder(${cat.id}, this.value)" placeholder="Папка"> <button class="btn-icon del" onclick="deleteCategory(${cat.id})" title="Удалить">${ICON.trash}</button> </div>`;
}

function toggleFolder(header) {
    const list = header.nextElementSibling;
    const chevron = header.querySelector('.tree-toggle');
    const isHidden = list.style.display === 'none';
    list.style.display = isHidden ? 'block' : 'none';
    if (chevron) chevron.classList.toggle('open');
}

function setCategoryFolder(id, folderName) {
    const clean = folderName.trim();
    if (clean) visualFolders[id] = clean; else delete visualFolders[id];
    localStorage.setItem('admin_cat_folders', JSON.stringify(visualFolders));
    renderCategoryTree();
    showToast(clean ? `Категория в папке "${clean}"` : 'Категория в корне');
}

async function updateCategory(id, field, value) {
    try { await fetch(`/api/categories/${id}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify({[field]:value}) }); showToast('Сохранено'); }
    catch(e){ showToast('Ошибка сохранения', true); }
}

async function addCategory() {
    const name = document.getElementById('cName').value.trim();
    if (!name) return showToast('Введите название', true);
    const btn = document.getElementById('btnAddCat'); btn.disabled = true;
    try { await fetch('/api/categories', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({name}) }); document.getElementById('cName').value = ''; await loadData(); }
    catch(e){ showToast('Ошибка', true); } finally { btn.disabled = false; }
}

async function deleteCategory(id) { if (confirm('Удалить категорию?')) { await fetch(`/api/categories/${id}`, {method:'DELETE'}); await loadData(); } }

function filterProducts() {
    const search = document.getElementById('pSearch').value.toLowerCase();
    const cat = document.getElementById('pFilterCat').value;
    filteredProducts = products.filter(p => (!search || p.name.toLowerCase().includes(search) || (p.slug && p.slug.toLowerCase().includes(search))) && (cat === 'all' || p.category_id == cat));
    totalPages = Math.ceil(filteredProducts.length / perPage);
    if (currentPage > totalPages) currentPage = totalPages || 1;
    renderProductsTable(); updatePagination();
}

function renderProductsTable() {
    const start = (currentPage - 1) * perPage;
    const items = filteredProducts.slice(start, start + perPage);
    const tbody = document.getElementById('tbody-prod');
    if (!tbody) return;
    tbody.innerHTML = items.map(p => {
        const final = (parseFloat(p.price) * (parseFloat(p.markup) || 1)).toFixed(2);
        const main = imagesMap[p.id]?.find(i => i.is_main) || imagesMap[p.id]?.[0];
        const imgHtml = main ? `<img src="${main.image_url}" class="thumb">` : `<div class="no-image">${ICON.image}</div>`;
        const catOpts = categories.map(c => `<option value="${c.id}" ${c.id == p.category_id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('');
        return `<tr data-id="${p.id}"> <td>${p.id}</td> <td><input class="edit-input" value="${escapeHtml(p.name)}" onchange="updateProduct(${p.id}, 'name', this.value)"></td> <td><input class="edit-input slug-cell" value="${escapeHtml(p.slug || '')}" onchange="updateProduct(${p.id}, 'slug', this.value)"></td> <td><input class="edit-input" type="number" step="0.01" value="${p.price}" onchange="updateProduct(${p.id}, 'price', this.value)"></td> <td><input class="edit-input" type="number" step="0.1" value="${p.markup || 1}" onchange="updateProduct(${p.id}, 'markup', this.value)" style="color:var(--primary)"></td> <td><strong>${final} ₽</strong></td> <td><select class="edit-input" onchange="updateProduct(${p.id}, 'unit', this.value)">${['Шт.','м2','тираж','пг.м.'].map(u => `<option ${p.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select></td> <td><select class="edit-input" onchange="updateProduct(${p.id}, 'category_id', this.value)"><option value="">—</option>${catOpts}</select></td> <td style="text-align:center">${imgHtml}</td> <td><div class="actions-cell"> <button class="btn-secondary" onclick="openImagesModal(${p.id}, '${escapeHtml(p.name).replace(/'/g, "\\'")}')" title="Изображения">${ICON.image}</button> <button class="btn-icon del" onclick="deleteProduct(${p.id})" title="Удалить">${ICON.trash}</button> </div></td> </tr>`;
    }).join('');
    document.getElementById('showingStart').innerText = filteredProducts.length ? start + 1 : 0;
    document.getElementById('showingEnd').innerText = Math.min(start + perPage, filteredProducts.length);
    document.getElementById('totalCount').innerText = filteredProducts.length;
}

function updatePagination() {
    const pInfo = document.getElementById('pageInfo');
    if (pInfo) pInfo.innerText = `${currentPage} / ${totalPages || 1}`;
    const btnFirst = document.getElementById('btnFirst');
    const btnPrev = document.getElementById('btnPrev');
    const btnNext = document.getElementById('btnNext');
    const btnLast = document.getElementById('btnLast');
    if (btnFirst) btnFirst.disabled = currentPage <= 1;
    if (btnPrev) btnPrev.disabled = currentPage <= 1;
    if (btnNext) btnNext.disabled = currentPage >= totalPages;
    if (btnLast) btnLast.disabled = currentPage >= totalPages;
}

function goToPage(p) { if (p < 1 || p > totalPages) return; currentPage = p; renderProductsTable(); updatePagination(); }
function changePerPage(val) { perPage = parseInt(val); currentPage = 1; filterProducts(); }

async function addProduct() {
    const body = { name: document.getElementById('pName').value.trim(), slug: document.getElementById('pSlug').value.trim(), price: parseFloat(document.getElementById('pPrice').value) || 0, markup: parseFloat(document.getElementById('pMarkup').value) || 1, unit: document.getElementById('pUnit').value, category_id: document.getElementById('pCatSelect').value || null };
    if (!body.name) return showToast('Введите название', true);
    const btn = document.getElementById('btnAddProd'); btn.disabled = true; btn.innerText = 'Добавление...';
    try { await fetch('/api/products', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body) }); showToast('Товар добавлен'); document.getElementById('pName').value = ''; document.getElementById('pSlug').value = ''; await loadData(); } catch(e) { showToast('Ошибка', true); } finally { btn.disabled = false; btn.innerText = 'Добавить в базу'; }
}

async function updateProduct(id, field, value) {
    const p = products.find(x => x.id === id); if (!p) return;
    const old = p[field]; p[field] = (field === 'price' || field === 'markup') ? parseFloat(value) : (field === 'category_id' ? (value || null) : value);
    try { await fetch(`/api/products/${id}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(p) }); if (['price','markup','unit','category_id'].includes(field)) filterProducts(); } catch(e) { p[field] = old; showToast('Ошибка', true); }
}

async function deleteProduct(id) { if (confirm('Удалить товар?')) { await fetch(`/api/products/${id}`, {method:'DELETE'}); await loadData(); } }

function openImagesModal(id, name) { currentProductId = id; document.getElementById('modalTitle').textContent = `Фото: ${name}`; document.getElementById('imagesModal').classList.add('active'); loadImages(); }
function closeImagesModal() { document.getElementById('imagesModal').classList.remove('active'); currentProductId = null; }
async function loadImages() { if (!currentProductId) return; try { currentImages = await (await fetch(`/api/products/${currentProductId}/images`)).json(); imagesMap[currentProductId] = currentImages; renderImages(); } catch(e){ showToast('Ошибка загрузки фото', true); } }

function renderImages() {
    const c = document.getElementById('imageList');
    if (!currentImages.length) { c.innerHTML = '<div class="empty-state">Нет изображений</div>'; return; }
    c.innerHTML = currentImages.map(img => `<div class="image-card"> <img src="${img.image_url}" loading="lazy"> <div class="image-info"><strong>${escapeHtml(img.filename?.slice(0,15)) || 'image'}</strong><br><span style="color:var(--text-muted)">alt: ${escapeHtml(img.alt_text || '—')}</span></div> <div class="image-actions"> <button class="btn-icon" onclick="editImageMeta(${img.id})" title="Редактировать">${ICON.edit}</button> <button class="btn-icon del" onclick="deleteImage(${img.id})" title="Удалить">${ICON.trash}</button> ${!img.is_main ? `<button class="btn-icon" onclick="setMainImage(${img.id})" title="Сделать главным">${ICON.star}</button>` : `<span class="main-badge">${ICON.star} </span>`} </div> </div>`).join('');
}

function editImageMeta(id) { currentEditImageId = id; const img = currentImages.find(i => i.id === id); if (!img) return; document.getElementById('editFilename').value = img.filename || ''; document.getElementById('editAlt').value = img.alt_text || ''; document.getElementById('editImageModal').classList.add('active'); }
function closeEditModal() { document.getElementById('editImageModal').classList.remove('active'); }
async function saveImageMetadata() { await fetch(`/api/images/${currentEditImageId}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ filename: document.getElementById('editFilename').value, alt_text: document.getElementById('editAlt').value }) }); closeEditModal(); loadImages(); showToast('Сохранено'); }
async function setMainImage(id) { await fetch(`/api/images/${id}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify({is_main:true}) }); loadImages(); }
async function deleteImage(id) { if (confirm('Удалить изображение?')) { await fetch(`/api/images/${id}`, {method:'DELETE'}); loadImages(); } }

function setupImageUpload() {
    const area = document.getElementById('dragArea'); const fileInput = document.getElementById('fileInput');
    if (!area || !fileInput) return;
    area.onclick = () => fileInput.click();
    ['dragenter', 'dragover'].forEach(e => area.addEventListener(e, ev => { ev.preventDefault(); area.classList.add('drag-active'); }));
    ['dragleave', 'drop'].forEach(e => area.addEventListener(e, ev => { ev.preventDefault(); area.classList.remove('drag-active'); }));
    area.addEventListener('drop', ev => { ev.preventDefault(); if (ev.dataTransfer.files[0]) uploadImage(ev.dataTransfer.files[0]); });
    fileInput.onchange = ev => { if (ev.target.files[0]) uploadImage(ev.target.files[0]); };
}

async function uploadImage(file) {
    if (!file?.type?.startsWith('image/')) return showToast('Только изображения', true);
    const s = document.getElementById('uploadStatus'); s.textContent = '⏳ Загрузка...';
    const fd = new FormData(); fd.append('image', file);
    try { await fetch(`/api/products/${currentProductId}/images`, { method: 'POST', body: fd }); s.textContent = '✅ Готово'; loadImages(); setTimeout(() => s.textContent = '', 2000); } catch(e) { s.textContent = '❌ Ошибка'; showToast(e.message, true); }
}

function setupModalClose() {
    document.querySelectorAll('.modal-overlay').forEach(m => m.addEventListener('click', e => { if (e.target === m) m.classList.remove('active'); }));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.modal-overlay').forEach(m => m.classList.remove('active')); });
}

// === SQL ФУНКЦИЯ ===
async function executeSqlQuery() {
    const query = document.getElementById('sqlQuery').value.trim();
    const resultDiv = document.getElementById('sqlResult');
    if (!query) return showToast('Введите SQL запрос', true);

    resultDiv.innerHTML = '<div class="loading">⏳ Выполняется...</div>';
    try {
        const res = await fetch('/api/sql', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query })
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || 'Ошибка выполнения');

        if (Array.isArray(data.data) && data.data.length > 0) {
            const keys = Object.keys(data.data[0]);
            let html = `<table class="sql-table"><thead><tr>${keys.map(k => `<th>${escapeHtml(k)}</th>`).join('')}</tr></thead><tbody>`;
            data.data.forEach(row => {
                html += `<tr>${keys.map(k => `<td>${escapeHtml(row[k] !== null ? String(row[k]) : 'NULL')}</td>`).join('')}</tr>`;
            });
            html += '</tbody></table>';
            resultDiv.innerHTML = `<div class="sql-success">✅ Запрос выполнен. Строк: ${data.data.length}</div>` + html;
        } else {
            const affected = data.data.affectedRows || 0;
            resultDiv.innerHTML = `<div class="sql-success">✅ Запрос выполнен успешно. Затронуто строк: ${affected}</div>`;
        }
    } catch (e) {
        resultDiv.innerHTML = `<div class="sql-error">❌ Ошибка: ${escapeHtml(e.message)}</div>`;
    }
}

// Глобальная привязка для inline onclick
window.switchTab = switchTab; window.autoSlug = autoSlug; window.filterProducts = filterProducts; window.goToPage = goToPage; window.changePerPage = changePerPage;
window.addProduct = addProduct; window.updateProduct = updateProduct; window.deleteProduct = deleteProduct;
window.addCategory = addCategory; window.updateCategory = updateCategory; window.deleteCategory = deleteCategory; window.toggleFolder = toggleFolder; window.setCategoryFolder = setCategoryFolder;
window.openImagesModal = openImagesModal; window.closeImagesModal = closeImagesModal; window.editImageMeta = editImageMeta; window.closeEditModal = closeEditModal;
window.saveImageMetadata = saveImageMetadata; window.setMainImage = setMainImage; window.deleteImage = deleteImage;
window.executeSqlQuery = executeSqlQuery;

document.addEventListener('DOMContentLoaded', () => { setupModalClose(); setupImageUpload(); loadData(); });