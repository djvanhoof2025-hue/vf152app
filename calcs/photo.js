// photo.js – калькулятор печати фотографий (стандартная + широкоформатная)
(function() {
    'use strict';

    const API_URL = '../api/products';

    // Коэффициенты для стандартной химической печати (как в copy.js)
    const standardRanges = [
        { min: 1, max: 10, coeff: 1.0 },
        { min: 11, max: 50, coeff: 0.9474 },
        { min: 51, max: 100, coeff: 0.8947 },
        { min: 101, max: 300, coeff: 0.8158 },
        { min: 301, max: 999999, coeff: 0.7895}
    ];

    // Коэффициенты для широкоформатной печати (относительно цены за 1-2 шт)
    const largeFormatRanges = [
        { min: 1, max: 2, coeff: 1.0 },
        { min: 3, max: 10, coeff: 0.8125 },
        { min: 11, max: 999999, coeff: 0.625 }
    ];

    // Форматы с размерами
    const chemicalFormats = [
        'А6 (100×150мм)',
        'А5 (150×210мм)',
        'А4 (200×300мм)',
        'А3 (300×400мм)',
        '300×450мм',
        '300×600мм',
        '300×900мм'
    ];

    const inkjetFormats = [
        'А6 (100×150мм)',
        'А5 (150×210мм)',
        'А4 (200×300мм)',
        'А3 (300×400мм)'
    ];

    const largeFormats = [
        'А2 (420×594мм)',
        'А1 (594×841мм)',
        'А0 (841×1189мм)'
    ];

    // --------------------------------------------------------------
    // Вспомогательные функции
    // --------------------------------------------------------------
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

    window.initPhotoCalculator = async function(container) {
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
                        <label>Категория</label>
                        <select class="compact-select" id="categorySelect">
                            <option value="standard">Стандартная печать</option>
                            <option value="large">Широкоформатная печать</option>
                        </select>
                    </div>
                    <div class="form-group select-wrapper">
                        <label>Формат</label>
                        <select class="compact-select" id="formatSelect"></select>
                    </div>
                    <div class="form-group select-wrapper">
                        <label>Тип печати</label>
                        <select class="compact-select" id="printTypeSelect"></select>
                    </div>
                    <div class="form-group">
                        <label>Количество, шт</label>
                        <input type="number" id="quantityInput" class="compact-input" min="1" value="1" step="1" placeholder="от 1">
                    </div>
                </div>

                <div class="price-summary">
                    <div class="price-per-item">
                        <span class="label">Цена за штуку</span>
                        <span class="value" id="pricePerUnit">— <small>₽</small></span>
                    </div>
                    <div class="price-details">
                        <div class="detail-row selected-options">
                            <span>Выбранные параметры:</span>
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

        const categorySelect = document.getElementById('categorySelect');
        const formatSelect = document.getElementById('formatSelect');
        const printTypeSelect = document.getElementById('printTypeSelect');
        const quantityInput = document.getElementById('quantityInput');
        const pricePerUnitSpan = document.getElementById('pricePerUnit');
        const totalPriceSpan = document.getElementById('totalPrice');
        const finalTotalSpan = document.getElementById('finalTotal');
        const selectedOptionsSpan = document.getElementById('selectedOptions');

        if (!categorySelect || !formatSelect || !printTypeSelect || !quantityInput ||
            !pricePerUnitSpan || !totalPriceSpan || !finalTotalSpan || !selectedOptionsSpan) {
            console.error('Не найдены элементы калькулятора');
            return;
        }

        // ----------------------------------------------------------
        // Динамическое обновление списков
        // ----------------------------------------------------------
        function updateFormatAndTypeOptions() {
            const category = categorySelect.value;
            let formats = [];
            let printTypes = [];

            if (category === 'standard') {
                printTypes = [
                    { value: 'химическая', label: 'Химическая' },
                    { value: 'струйная', label: 'Струйная' }
                ];
                const currentPrintType = printTypeSelect.value;
                if (currentPrintType === 'струйная') {
                    formats = [...inkjetFormats];
                } else {
                    formats = [...chemicalFormats];
                }
            } else {
                printTypes = [
                    { value: 'струйная', label: 'Струйная (широкоформатная)' }
                ];
                formats = [...largeFormats];
            }

            const oldFormat = formatSelect.value;
            formatSelect.innerHTML = '';
            formats.forEach(f => {
                const option = document.createElement('option');
                option.value = f;
                option.textContent = f;
                formatSelect.appendChild(option);
            });
            if (formats.includes(oldFormat)) formatSelect.value = oldFormat;
            else formatSelect.value = formats[0] || '';

            const oldPrintType = printTypeSelect.value;
            printTypeSelect.innerHTML = '';
            printTypes.forEach(pt => {
                const option = document.createElement('option');
                option.value = pt.value;
                option.textContent = pt.label;
                printTypeSelect.appendChild(option);
            });
            if (printTypes.some(pt => pt.value === oldPrintType)) {
                printTypeSelect.value = oldPrintType;
            } else {
                printTypeSelect.value = printTypes[0]?.value || '';
            }

            updateMaxQuantity();
            updatePrices();
        }

        function updateMaxQuantity() {
            const category = categorySelect.value;
            const printType = printTypeSelect.value;
            let maxVal = 10000;
            if (category === 'standard' && printType === 'струйная') {
                maxVal = 10;
            }
            quantityInput.max = maxVal;
            quantityInput.placeholder = `от 1 шт`;
            // Не корректируем значение здесь – только в validateAndUpdate
        }

        function getBasePrice(format, printType, category) {
            let searchName;
            if (category === 'standard') {
                searchName = `Фотопечать ${format} ${printType}`;
            } else {
                searchName = `Фотопечать ${format} струйная`;
            }
            const product = findProduct(products, searchName);
            return product ? Number(product.price) : 0;
        }

        function getPricePerItem(format, printType, category, qty) {
            let basePrice = getBasePrice(format, printType, category);
            if (basePrice === 0) return 0;

            if (category === 'standard') {
                if (printType === 'струйная') {
                    return basePrice;
                } else {
                    const coeff = getCoefficient(standardRanges, qty);
                    return Math.round(basePrice * coeff);
                }
            } else {
                const coeff = getCoefficient(largeFormatRanges, qty);
                return Math.round(basePrice * coeff);
            }
        }

        function updatePrices() {
            const qtyRaw = quantityInput.value.trim();
            let qty = (qtyRaw === '' || isNaN(parseInt(qtyRaw, 10))) ? 0 : parseInt(qtyRaw, 10);
            const maxQty = parseInt(quantityInput.max, 10) || 10000;

            // Корректируем только если есть число и оно выходит за пределы
            if (qty !== 0 && qty > maxQty) {
                qty = maxQty;
                quantityInput.value = maxQty;
            }

            // Если поле пустое или 0 – показываем прочерки
            if (qty === 0) {
                pricePerUnitSpan.innerHTML = '— <small>₽</small>';
                totalPriceSpan.textContent = '— ₽';
                finalTotalSpan.textContent = '— ₽';
                selectedOptionsSpan.textContent = '—';
                return;
            }

            const category = categorySelect.value;
            const format = formatSelect.value;
            const printType = printTypeSelect.value;

            let pricePerItem = getPricePerItem(format, printType, category, qty);
            let total = pricePerItem * qty;
            let warning = null;

            if (pricePerItem === 0) {
                let searchDesc = `Фотопечать ${format} ${printType}`;
                if (category === 'large') searchDesc = `Фотопечать ${format} струйная`;
                warning = `Цена для "${searchDesc}" не найдена в базе`;
            }

            if (pricePerItem === 0) {
                pricePerUnitSpan.innerHTML = '0 <small>₽</small>';
                totalPriceSpan.textContent = '0 ₽';
                finalTotalSpan.textContent = '0 ₽';
            } else {
                pricePerUnitSpan.innerHTML = pricePerItem.toLocaleString() + ' <small>₽</small>';
                totalPriceSpan.textContent = total.toLocaleString() + ' ₽';
                finalTotalSpan.textContent = total.toLocaleString() + ' ₽';
            }

            let printTypeText = '';
            if (category === 'standard') {
                printTypeText = (printType === 'химическая') ? 'Химическая' : 'Струйная';
            } else {
                printTypeText = 'Струйная (широкоформатная)';
            }
            selectedOptionsSpan.textContent = `${format}, ${printTypeText}`;

            const existingWarning = container.querySelector('.price-warning');
            if (warning) {
                if (!existingWarning) {
                    const warningDiv = document.createElement('div');
                    warningDiv.className = 'price-warning';
                    warningDiv.textContent = `⚠️ ${warning}`;
                    const detailsBlock = container.querySelector('.price-details');
                    if (detailsBlock) detailsBlock.appendChild(warningDiv);
                } else {
                    existingWarning.textContent = `⚠️ ${warning}`;
                }
            } else {
                if (existingWarning) existingWarning.remove();
            }
        }

        function validateAndUpdate() {
            const qtyRaw = quantityInput.value.trim();

            // Если поле не пустое и содержит число – корректируем границы
            if (qtyRaw !== '' && !isNaN(parseInt(qtyRaw, 10))) {
                let qty = parseInt(qtyRaw, 10);
                const maxQty = parseInt(quantityInput.max, 10) || 10000;
                if (qty < 1) qty = 1;
                if (qty > maxQty) qty = maxQty;
                if (qty != qtyRaw) {
                    quantityInput.value = qty;
                    quantityInput.style.borderColor = '#D10808';
                    setTimeout(() => quantityInput.style.borderColor = '', 800);
                }
            }

            updatePrices();
        }

        // Обработчики событий
        categorySelect.addEventListener('change', () => {
            updateFormatAndTypeOptions();
            validateAndUpdate();
        });

        printTypeSelect.addEventListener('change', () => {
            if (categorySelect.value === 'standard') {
                const currentPrintType = printTypeSelect.value;
                const newFormats = (currentPrintType === 'струйная') ? [...inkjetFormats] : [...chemicalFormats];
                const oldFormat = formatSelect.value;
                formatSelect.innerHTML = '';
                newFormats.forEach(f => {
                    const option = document.createElement('option');
                    option.value = f;
                    option.textContent = f;
                    formatSelect.appendChild(option);
                });
                if (newFormats.includes(oldFormat)) formatSelect.value = oldFormat;
                else formatSelect.value = newFormats[0] || '';
            }
            updateMaxQuantity();
            validateAndUpdate();
        });

        formatSelect.addEventListener('change', () => updatePrices());

        let debounceTimer;
        quantityInput.addEventListener('input', function() {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => updatePrices(), 150);
        });
        quantityInput.addEventListener('blur', validateAndUpdate);
        quantityInput.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                validateAndUpdate();
            }
        });

        updateFormatAndTypeOptions();
    }

    // Автоматическая инициализация
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            const container = document.getElementById('photo-calculator-container');
            if (container) window.initPhotoCalculator(container);
        });
    } else {
        const container = document.getElementById('photo-calculator-container');
        if (container) window.initPhotoCalculator(container);
    }

    if (typeof window !== 'undefined') {
        window._calcRegistry = window._calcRegistry || {};
        window._calcRegistry['photo.js'] = window.initPhotoCalculator;
    }
})();