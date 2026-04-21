// binding.js – калькулятор брошюровки (А4/А3, страницы, тип пружины, обложка/подложка, тираж)
(function() {
    'use strict';

    const API_URL = '../api/products';

    // Коэффициенты для количества страниц (относительно базовой цены 350 руб. за 1-80 стр.)
    const pageRanges = [
        { min: 1, max: 80, coeff: 1.0 },
        { min: 81, max: 250, coeff: 500 / 350 },   // ≈ 1.428571
        { min: 251, max: 480, coeff: 650 / 350 }    // ≈ 1.857143
    ];

    // Коэффициенты для количества экземпляров (как в copy.js)
    const quantityRanges = [
        { min: 1, max: 10, coeff: 1.0 },
        { min: 11, max: 50, coeff: 0.8889 },
        { min: 51, max: 100, coeff: 0.7778 },
        { min: 101, max: 300, coeff: 0.6111 },
        { min: 301, max: 999999, coeff: 0.5556 }
    ];

    // Нормализация строки для поиска в БД
    function normalize(str) {
        if (!str) return '';
        return str.toString().toLowerCase()
            .replace(/[аa]/g, 'a')
            .replace(/[еe]/g, 'e')
            .replace(/[хx×]/g, 'x')
            .replace(/[\/\(\)\+]/g, '')
            .replace(/\s/g, '');
    }

    function findProduct(products, searchName) {
        const normSearch = normalize(searchName);
        return products.find(item => normalize(item.name).includes(normSearch));
    }

    function getCoefficient(ranges, qty) {
        for (let i = 0; i < ranges.length; i++) {
            const range = ranges[i];
            if (qty >= range.min && qty <= range.max) return range.coeff;
        }
        return 1.0;
    }

    // Получение базовой цены брошюровки (350 руб.)
    function getBindingBasePrice(products) {
        const product = findProduct(products, 'Брошюровка');
        return product ? Number(product.price) : 0;
    }

    // Получение цены за одну опцию (обложка или подложка) для формата
    function getOptionPrice(products, format) {
        const searchName = (format === 'A4') ? 'Обложка/подложка А4' : 'Обложка/подложка А3';
        const product = findProduct(products, searchName);
        return product ? Number(product.price) : 0;
    }

    window.initBindingCalculator = async function(container) {
        if (!container) return;
        container.innerHTML = '<div class="price-calculator-compact" style="text-align:center; padding:32px;">⏳ Загрузка данных...</div>';

        try {
            const response = await fetch(API_URL);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const products = await response.json();
            if (!Array.isArray(products) || products.length === 0) throw new Error('Нет данных');
            renderCalculator(container, products);
        } catch (err) {
            console.error('Ошибка загрузки:', err);
            container.innerHTML = `
                <div class="price-calculator-compact" style="border-color:#D10808; text-align:center; padding:32px;">
                    <div style="font-size:2rem; margin-bottom:12px;">⚠️</div>
                    <div style="color:#D10808; font-weight:600; margin-bottom:12px;">Не удалось загрузить данные</div>
                    <div style="font-size:0.9rem; margin-bottom:20px;">${err.message}</div>
                    <button onclick="location.reload()" style="background:#3D3D3D; color:white; border:none; padding:10px 24px; border-radius:6px; cursor:pointer;">⟳ Повторить</button>
                </div>
            `;
        }
    };

    function renderCalculator(container, products) {
        if (!products || products.length === 0) {
            container.innerHTML = `<div class="price-calculator-compact" style="text-align:center;padding:32px;"><strong>⚠️ Нет данных для расчёта</strong><br>Проверьте подключение к серверу</div>`;
            return;
        }

        container.innerHTML = `
            <div class="price-calculator-compact">
                <div class="compact-form">
                    <div class="form-group select-wrapper">
                        <label>Формат брошюровки</label>
                        <select class="compact-select" id="formatSelect">
                            <option value="A4">А4</option>
                            <option value="A3">А3</option>
                        </select>
                    </div>
                    <div class="form-group select-wrapper">
                        <label>Тип пружины</label>
                        <select class="compact-select" id="springTypeSelect">
                            <option value="plastic">Пластик (до 480 стр.)</option>
                            <option value="metal">Металл (до 250 стр.)</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Количество страниц</label>
                        <input type="number" id="pagesInput" class="compact-input" min="1" max="480" value="1" step="1" placeholder="от 1 до 480">
                    </div>
                    <div class="form-group">
                        <label>Количество экземпляров</label>
                        <input type="number" id="quantityInput" class="compact-input" min="1" max="10000" value="1" step="1" placeholder="от 1 шт">
                    </div>
                </div>

                <div class="additional-options">
                    <div class="option-row">
                        <div class="checkbox-wrapper">
                            <input type="checkbox" id="coverCheckbox">
                            <label for="coverCheckbox">Обложка пластиковая, прозрачная</label>
                        </div>
                    </div>
                    <div class="option-row">
                        <div class="checkbox-wrapper">
                            <input type="checkbox" id="backingCheckbox">
                            <label for="backingCheckbox">Подложка пластиковая, прозрачная или картон 300гр</label>
                        </div>
                    </div>
                </div>

                <div class="price-summary">
                    <div class="price-per-item">
                        <span class="label">Цена за 1 экземпляр</span>
                        <span class="value" id="pricePerUnit">— <small>₽</small></span>
                    </div>
                    <div class="price-details">
                        <div class="detail-row selected-options">
                            <span>Параметры:</span>
                            <span id="selectedOptions">—</span>
                        </div>
                        <div class="detail-row">
                            <span>Стоимость тиража:</span>
                            <span id="totalPrice">— ₽</span>
                        </div>
                        <div class="detail-row total-row">
                            <span>ИТОГО:</span>
                            <span id="finalTotal">— ₽</span>
                        </div>
                    </div>
                </div>
            </div>
        `;

        // Добавляем стили для разделения строк (если они ещё не добавлены в глобальный CSS)
        if (!document.querySelector('#binding-inline-styles')) {
            const style = document.createElement('style');
            style.id = 'binding-inline-styles';
            style.textContent = `
                .option-row {
                    margin-bottom: 12px;
                    padding: 4px 0;
                    border-bottom: 1px solid #e0e0e0;
                }
                .option-row:last-child {
                    border-bottom: none;
                }
                .checkbox-wrapper {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                }
                .checkbox-wrapper label {
                    cursor: pointer;
                }
            `;
            document.head.appendChild(style);
        }

        const formatSelect = document.getElementById('formatSelect');
        const springTypeSelect = document.getElementById('springTypeSelect');
        const pagesInput = document.getElementById('pagesInput');
        const quantityInput = document.getElementById('quantityInput');
        const coverCheckbox = document.getElementById('coverCheckbox');
        const backingCheckbox = document.getElementById('backingCheckbox');
        const pricePerUnitSpan = document.getElementById('pricePerUnit');
        const totalPriceSpan = document.getElementById('totalPrice');
        const finalTotalSpan = document.getElementById('finalTotal');
        const selectedOptionsSpan = document.getElementById('selectedOptions');

        if (!formatSelect || !springTypeSelect || !pagesInput || !quantityInput || !coverCheckbox || !backingCheckbox ||
            !pricePerUnitSpan || !totalPriceSpan || !finalTotalSpan || !selectedOptionsSpan) {
            console.error('Не найдены элементы калькулятора');
            return;
        }

        function updatePagesMax() {
            const springType = springTypeSelect.value;
            const maxPages = (springType === 'metal') ? 250 : 480;
            pagesInput.max = maxPages;
            pagesInput.placeholder = `от 1 до ${maxPages}`;
            return maxPages;
        }

        function updatePrices() {
            const pagesRaw = pagesInput.value.trim();
            const qtyRaw = quantityInput.value.trim();

            let pages = (pagesRaw === '' || isNaN(parseInt(pagesRaw, 10))) ? 0 : parseInt(pagesRaw, 10);
            let qty = (qtyRaw === '' || isNaN(parseInt(qtyRaw, 10))) ? 0 : parseInt(qtyRaw, 10);

            const maxPages = updatePagesMax();

            if (pages !== 0 && pages > maxPages) {
                pages = maxPages;
                pagesInput.value = maxPages;
            }
            if (qty !== 0 && qty > 10000) {
                qty = 10000;
                quantityInput.value = 10000;
            }

            // Если хотя бы одно поле пустое или ноль – не считаем
            if (pages === 0 || qty === 0) {
                pricePerUnitSpan.innerHTML = '— <small>₽</small>';
                totalPriceSpan.textContent = '— ₽';
                finalTotalSpan.textContent = '— ₽';
                selectedOptionsSpan.textContent = '—';
                return;
            }

            const format = formatSelect.value;
            const withCover = coverCheckbox.checked;
            const withBacking = backingCheckbox.checked;

            const bindingBase = getBindingBasePrice(products);
            if (bindingBase === 0) {
                pricePerUnitSpan.innerHTML = '0 <small>₽</small>';
                totalPriceSpan.textContent = '0 ₽';
                finalTotalSpan.textContent = '0 ₽';
                selectedOptionsSpan.textContent = 'Цена брошюровки не найдена в БД';
                return;
            }

            const pageCoeff = getCoefficient(pageRanges, pages);
            const bindingPricePerItemBeforeQty = bindingBase * pageCoeff;

            const optionUnitPrice = getOptionPrice(products, format);
            let extraPerItem = 0;
            if (withCover) extraPerItem += optionUnitPrice;
            if (withBacking) extraPerItem += optionUnitPrice;

            const basePerItem = bindingPricePerItemBeforeQty + extraPerItem;
            const qtyCoeff = getCoefficient(quantityRanges, qty);
            const discountedPerItem = Math.round(basePerItem * qtyCoeff);
            const totalWithoutDiscount = qty * basePerItem;
            const finalTotal = qty * discountedPerItem;

            pricePerUnitSpan.innerHTML = discountedPerItem.toLocaleString() + ' <small>₽</small>';
            totalPriceSpan.textContent = totalWithoutDiscount.toLocaleString() + ' ₽';
            finalTotalSpan.textContent = finalTotal.toLocaleString() + ' ₽';

            const springText = springTypeSelect.value === 'plastic' ? 'пластик' : 'металл';
            let options = [];
            if (withCover) options.push('обложка');
            if (withBacking) options.push('подложка');
            let extraStr = options.length ? ` (${options.join('+')})` : '';
            selectedOptionsSpan.textContent = `${format}, ${springText} пружина, ${pages} стр.${extraStr}`;
        }

        function validateAndUpdate() {
            const pagesRaw = pagesInput.value.trim();
            const qtyRaw = quantityInput.value.trim();

            // Корректируем страницы, только если поле не пустое и содержит число
            if (pagesRaw !== '' && !isNaN(parseInt(pagesRaw, 10))) {
                let pages = parseInt(pagesRaw, 10);
                const maxPages = (springTypeSelect.value === 'metal') ? 250 : 480;
                if (pages < 1) pages = 1;
                if (pages > maxPages) pages = maxPages;
                if (pages != pagesRaw) pagesInput.value = pages;
            }

            // Корректируем экземпляры, только если поле не пустое и содержит число
            if (qtyRaw !== '' && !isNaN(parseInt(qtyRaw, 10))) {
                let qty = parseInt(qtyRaw, 10);
                if (qty < 1) qty = 1;
                if (qty > 10000) qty = 10000;
                if (qty != qtyRaw) quantityInput.value = qty;
            }

            updatePrices();
        }

        // Обработчики событий
        formatSelect.addEventListener('change', updatePrices);
        springTypeSelect.addEventListener('change', () => {
            updatePagesMax();
            validateAndUpdate();
        });
        pagesInput.addEventListener('input', updatePrices);
        pagesInput.addEventListener('blur', validateAndUpdate);
        quantityInput.addEventListener('input', updatePrices);
        quantityInput.addEventListener('blur', validateAndUpdate);
        coverCheckbox.addEventListener('change', updatePrices);
        backingCheckbox.addEventListener('change', updatePrices);

        updatePagesMax();
        updatePrices();
    }

    // Автоматическая инициализация
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            const container = document.getElementById('binding-calculator-container');
            if (container) window.initBindingCalculator(container);
        });
    } else {
        const container = document.getElementById('binding-calculator-container');
        if (container) window.initBindingCalculator(container);
    }

    if (typeof window !== 'undefined') {
        window._calcRegistry = window._calcRegistry || {};
        window._calcRegistry['binding.js'] = window.initBindingCalculator;
    }
})();