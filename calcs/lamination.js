// lamination.js – калькулятор пакетной ламинации (с возможностью очистки поля количества)
(function() {
    'use strict';
    const API_URL = '../api/products';

    const quantityRanges = [
        { min: 1, max: 10, coeff: 1.0 },
        { min: 11, max: 50, coeff: 0.8 },
        { min: 51, max: 999999, coeff: 0.7 }
    ];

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

    function getBasePrice(products, formatName) {
        const product = findProduct(products, formatName);
        return product ? Number(product.price) : 0;
    }

    window.initLaminationCalculator = async function(container) {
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
                        <label>Формат</label>
                        <select class="compact-select" id="formatSelect">
                            <option value="Пакетная ламинация до А4 (210x297мм)">До А4 (210×297мм)</option>
                            <option value="Пакетная ламинация А4 80-100мкр (210x297мм)">А4 80-100мкр (210×297мм)</option>
                            <option value="Пакетная ламинация А4 250мкр (210x297мм)">А4 250мкр (210×297мм)</option>
                            <option value="Пакетная ламинация А3 80-100мкр (297x420мм)">А3 80-100мкр (297×420мм)</option>
                            <option value="Пакетная ламинация А3 250мкр (297x420мм)">А3 250мкр (297×420мм)</option>
                            <option value="Пакетная ламинация А2 80-100мкр (420x594мм)">А2 80-100мкр (420×594мм)</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Количество, шт</label>
                        <input type="number" id="quantityInput" class="compact-input" min="1" max="10000" value="1" step="1" placeholder="от 1">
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

        const formatSelect = document.getElementById('formatSelect');
        const quantityInput = document.getElementById('quantityInput');
        const pricePerUnitSpan = document.getElementById('pricePerUnit');
        const totalPriceSpan = document.getElementById('totalPrice');
        const finalTotalSpan = document.getElementById('finalTotal');
        const selectedOptionsSpan = document.getElementById('selectedOptions');

        if (!formatSelect || !quantityInput || !pricePerUnitSpan || !totalPriceSpan || !finalTotalSpan || !selectedOptionsSpan) {
            console.error('Не найдены элементы калькулятора');
            return;
        }

        // Автоматическое выделение текста при фокусе для удобного перезаполнения
        quantityInput.addEventListener('focus', function() {
            this.select();
        });

        function getCoefficient(qty) {
            for (let i = 0; i < quantityRanges.length; i++) {
                const range = quantityRanges[i];
                if (qty >= range.min && qty <= range.max) return range.coeff;
            }
            return 1.0;
        }

        function updateSelectedOptions() {
            const formatText = formatSelect.options[formatSelect.selectedIndex]?.text || formatSelect.value;
            selectedOptionsSpan.textContent = formatText;
        }

        function updatePrices() {
            const rawValue = quantityInput.value.trim();
            // Если поле пустое – не считаем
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
            // Не перезаписываем поле, если оно было пустым, но если введено некорректное – корректируем
            if (quantityInput.value !== String(qty) && rawValue !== '') {
                quantityInput.value = qty;
            }

            const formatValue = formatSelect.value;
            updateSelectedOptions();

            let basePrice = getBasePrice(products, formatValue);
            const warningDiv = container.querySelector('.price-warning');
            if (basePrice === 0) {
                if (!warningDiv) {
                    const newWarning = document.createElement('div');
                    newWarning.className = 'price-warning';
                    newWarning.textContent = '⚠️ Цена для выбранного формата не найдена';
                    const detailsBlock = container.querySelector('.price-details');
                    if (detailsBlock) detailsBlock.appendChild(newWarning);
                }
                pricePerUnitSpan.innerHTML = '0 <small>₽</small>';
                totalPriceSpan.textContent = '0 ₽';
                finalTotalSpan.textContent = '0 ₽';
                return;
            }
            if (warningDiv) warningDiv.remove();

            const coeff = getCoefficient(qty);
            const pricePerItem = Math.round(basePrice * coeff);
            const total = qty * pricePerItem;

            pricePerUnitSpan.innerHTML = pricePerItem.toLocaleString() + ' <small>₽</small>';
            totalPriceSpan.textContent = total.toLocaleString() + ' ₽';
            finalTotalSpan.textContent = total.toLocaleString() + ' ₽';
        }

        function handleBlur() {
            const rawValue = quantityInput.value.trim();
            if (rawValue === '') {
                // Оставляем поле пустым, ничего не делаем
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

        formatSelect.addEventListener('change', () => {
            updatePrices();
        });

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

        // Первоначальный расчёт
        updatePrices();
    }

    if (typeof window !== 'undefined') {
        window._calcRegistry = window._calcRegistry || {};
        window._calcRegistry['lamination.js'] = window.initLaminationCalculator;
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            const container = document.getElementById('lamination-calculator-container');
            if (container) window.initLaminationCalculator(container);
        });
    } else {
        const container = document.getElementById('lamination-calculator-container');
        if (container) window.initLaminationCalculator(container);
    }
})();