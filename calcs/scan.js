// scan.js – калькулятор сканирования документов
(function() {
    'use strict';
    const API_URL = '../api/products';

    // Коэффициенты для количества страниц (1-50, 51+)
    const quantityRanges = {
        'Сканирование подготовленные документы до А4': [
            { min: 1, max: 50, coeff: 1.0 },
            { min: 51, max: 999999, coeff: 25/35 }  // 0.7143
        ],
        'Сканирование подготовленные документы А3': [
            { min: 1, max: 50, coeff: 1.0 },
            { min: 51, max: 999999, coeff: 45/60 }  // 0.75
        ],
        'Сканирование широкоформатные А2': [
            { min: 1, max: 50, coeff: 1.0 },
            { min: 51, max: 999999, coeff: 175/190 } // 0.9211
        ],
        'Сканирование широкоформатные А1': [
            { min: 1, max: 50, coeff: 1.0 },
            { min: 51, max: 999999, coeff: 240/250 } // 0.96
        ],
        'Сканирование широкоформатные А0': [
            { min: 1, max: 50, coeff: 1.0 },
            { min: 51, max: 999999, coeff: 300/320 } // 0.9375
        ],
        'Сканирование сшитые ветхие до А4': [
            { min: 1, max: 50, coeff: 1.0 },
            { min: 51, max: 999999, coeff: 40/45 }   // 0.8889
        ],
        'Сканирование сшитые ветхие до А3': [
            { min: 1, max: 50, coeff: 1.0 },
            { min: 51, max: 999999, coeff: 65/75 }   // 0.8667
        ]
    };

    // Черновое сканирование – без скидки
    const roughOnlyFormats = ['А2', 'А1', 'А0'];

    // Нормализация строки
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
        return products.find(item => {
            const normName = normalize(item.name);
            return normName.includes(normSearch);
        });
    }

    function getBasePrice(products, productName) {
        const product = findProduct(products, productName);
        return product ? Number(product.price) : 0;
    }

    function getCoefficient(ranges, qty) {
        for (let i = 0; i < ranges.length; i++) {
            if (qty >= ranges[i].min && qty <= ranges[i].max) return ranges[i].coeff;
        }
        return 1.0;
    }

    window.initScanCalculator = async function(container) {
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
                        <label>Тип документов</label>
                        <select class="compact-select" id="typeSelect">
                            <option value="prepared">Подготовленные документы</option>
                            <option value="wide">Широкоформатные документы</option>
                            <option value="old">Сшитые, ветхие документы</option>
                            <option value="rough">Черновое сканирование (документы, чертежи, газеты)</option>
                        </select>
                    </div>
                    <div class="form-group select-wrapper">
                        <label>Формат</label>
                        <select class="compact-select" id="formatSelect"></select>
                    </div>
                    <div class="form-group">
                        <label>Количество страниц</label>
                        <input type="number" id="quantityInput" class="compact-input" min="1" max="10000" value="1" step="1" placeholder="от 1">
                    </div>
                </div>

                <div class="price-summary">
                    <div class="price-per-item">
                        <span class="label">Цена за страницу</span>
                        <span class="value" id="pricePerUnit">— <small>₽</small></span>
                    </div>
                    <div class="price-details">
                        <div class="detail-row selected-options">
                            <span>Выбранные параметры:</span>
                            <span id="selectedOptions">—</span>
                        </div>
                        <div class="detail-row">
                            <span>Стоимость заказа:</span>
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

        const typeSelect = document.getElementById('typeSelect');
        const formatSelect = document.getElementById('formatSelect');
        const quantityInput = document.getElementById('quantityInput');
        const pricePerUnitSpan = document.getElementById('pricePerUnit');
        const totalPriceSpan = document.getElementById('totalPrice');
        const finalTotalSpan = document.getElementById('finalTotal');
        const selectedOptionsSpan = document.getElementById('selectedOptions');

        if (!typeSelect || !formatSelect || !quantityInput || !pricePerUnitSpan || !totalPriceSpan || !finalTotalSpan || !selectedOptionsSpan) {
            console.error('Не найдены элементы калькулятора');
            return;
        }

        // Автовыделение текста в поле количества
        quantityInput.addEventListener('focus', function() { this.select(); });

        // Сопоставление типов и форматов
        const formatsByType = {
            prepared: [
                { value: 'Сканирование подготовленные документы до А4', label: 'До А4 (210×297мм)' },
                { value: 'Сканирование подготовленные документы А3', label: 'А3 (297×420мм)' }
            ],
            wide: [
                { value: 'Сканирование широкоформатные А2', label: 'А2 (420×594мм)' },
                { value: 'Сканирование широкоформатные А1', label: 'А1 (594×841мм)' },
                { value: 'Сканирование широкоформатные А0', label: 'А0 (841×1189мм)' }
            ],
            old: [
                { value: 'Сканирование сшитые ветхие до А4', label: 'До А4 (210×297мм)' },
                { value: 'Сканирование сшитые ветхие до А3', label: 'А3 (297×420мм)' }
            ],
            rough: [
                { value: 'Черновое сканирование А2', label: 'А2 (420×594мм)' },
                { value: 'Черновое сканирование А1', label: 'А1 (594×841мм)' },
                { value: 'Черновое сканирование А0', label: 'А0 (841×1189мм)' }
            ]
        };

        function updateFormatOptions() {
            const type = typeSelect.value;
            const formats = formatsByType[type] || [];
            const currentValue = formatSelect.value;
            formatSelect.innerHTML = '';
            formats.forEach(f => {
                const option = document.createElement('option');
                option.value = f.value;
                option.textContent = f.label;
                formatSelect.appendChild(option);
            });
            if (formats.some(f => f.value === currentValue)) {
                formatSelect.value = currentValue;
            } else if (formats.length > 0) {
                formatSelect.value = formats[0].value;
            }
        }

        function updateSelectedOptions() {
            const type = typeSelect.value;
            const formatText = formatSelect.options[formatSelect.selectedIndex]?.text || formatSelect.value;
            let typeText = '';
            switch(type) {
                case 'prepared': typeText = 'Подготовленные'; break;
                case 'wide': typeText = 'Широкоформатные'; break;
                case 'old': typeText = 'Сшитые/ветхие'; break;
                case 'rough': typeText = 'Черновое'; break;
            }
            selectedOptionsSpan.textContent = `${typeText}, ${formatText}`;
        }

        function getPriceForItem(productValue, qty) {
            const basePrice = getBasePrice(products, productValue);
            if (basePrice === 0) return 0;
            const type = typeSelect.value;
            if (type === 'rough') {
                // Черновое сканирование – без скидки
                return basePrice;
            } else {
                const ranges = quantityRanges[productValue];
                if (!ranges) return basePrice;
                const coeff = getCoefficient(ranges, qty);
                return Math.round(basePrice * coeff);
            }
        }

        function updatePrices() {
            const rawValue = quantityInput.value.trim();
            if (rawValue === '') {
                pricePerUnitSpan.innerHTML = '— <small>₽</small>';
                totalPriceSpan.textContent = '— ₽';
                finalTotalSpan.textContent = '— ₽';
                updateSelectedOptions();
                return;
            }

            let qty = parseInt(rawValue, 10);
            if (isNaN(qty) || qty < 1) qty = 1;
            if (qty > 10000) qty = 10000;
            if (quantityInput.value !== String(qty) && rawValue !== '') {
                quantityInput.value = qty;
            }

            const productValue = formatSelect.value;
            updateSelectedOptions();

            let pricePerItem = getPriceForItem(productValue, qty);
            const warningDiv = container.querySelector('.price-warning');
            if (pricePerItem === 0) {
                if (!warningDiv) {
                    const newWarning = document.createElement('div');
                    newWarning.className = 'price-warning';
                    newWarning.textContent = '⚠️ Цена для выбранного типа и формата не найдена';
                    const detailsBlock = container.querySelector('.price-details');
                    if (detailsBlock) detailsBlock.appendChild(newWarning);
                }
                pricePerUnitSpan.innerHTML = '0 <small>₽</small>';
                totalPriceSpan.textContent = '0 ₽';
                finalTotalSpan.textContent = '0 ₽';
                return;
            }
            if (warningDiv) warningDiv.remove();

            const total = qty * pricePerItem;
            pricePerUnitSpan.innerHTML = pricePerItem.toLocaleString() + ' <small>₽</small>';
            totalPriceSpan.textContent = total.toLocaleString() + ' ₽';
            finalTotalSpan.textContent = total.toLocaleString() + ' ₽';
        }

        function handleBlur() {
            const rawValue = quantityInput.value.trim();
            if (rawValue === '') {
                updatePrices();
                return;
            }
            let qty = parseInt(rawValue, 10);
            if (isNaN(qty) || qty < 1) qty = 1;
            if (qty > 10000) qty = 10000;
            if (String(qty) !== rawValue) {
                quantityInput.value = qty;
            }
            updatePrices();
        }

        typeSelect.addEventListener('change', () => {
            updateFormatOptions();
            updatePrices();
        });
        formatSelect.addEventListener('change', updatePrices);

        let debounceTimer;
        quantityInput.addEventListener('input', function() {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(updatePrices, 150);
        });
        quantityInput.addEventListener('blur', handleBlur);
        quantityInput.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                handleBlur();
            }
        });

        updateFormatOptions();
        updatePrices();
    }

    if (typeof window !== 'undefined') {
        window._calcRegistry = window._calcRegistry || {};
        window._calcRegistry['scan.js'] = window.initScanCalculator;
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            const container = document.getElementById('scan-calculator-container');
            if (container) window.initScanCalculator(container);
        });
    } else {
        const container = document.getElementById('scan-calculator-container');
        if (container) window.initScanCalculator(container);
    }
})();