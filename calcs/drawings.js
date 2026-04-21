(function() {
    'use strict';

    const API_URL = '../api/products';

    // --------------------------------------------------------------
    // Нормализация строки (единый стандарт для всех калькуляторов)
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

    // --------------------------------------------------------------
    // Поиск товара: сначала точное совпадение, затем частичное
    // --------------------------------------------------------------
    function findProduct(products, searchName) {
        const normSearch = normalize(searchName);
        
        // 1. Точное совпадение
        let exactMatch = products.find(item => normalize(item.name) === normSearch);
        if (exactMatch) return exactMatch;
        
        // 2. Частичное совпадение (includes)
        const matches = products.filter(item => normalize(item.name).includes(normSearch));
        if (matches.length === 0) return null;
        
        // 3. Сортировка: чем короче название, тем выше приоритет
        matches.sort((a, b) => a.name.length - b.name.length);
        return matches[0];
    }

    function getBasePrice(products, productName) {
        const product = findProduct(products, productName);
        if (!product) {
            console.warn(`❌ Не найдено в БД: "${productName}"`);
            return 0;
        }
        return Number(product.price);
    }

    // --------------------------------------------------------------
    // Инициализация калькулятора
    // --------------------------------------------------------------
    window.initDrawingsCalculator = async function(container) {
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

    // --------------------------------------------------------------
    // Рендеринг и логика
    // --------------------------------------------------------------
    function renderCalculator(container, products) {
        container.innerHTML = `
            <div class="price-calculator-compact">
                <div class="compact-form">
                    <div class="form-group select-wrapper">
                        <label>Формат</label>
                        <select class="compact-select" id="formatSelect">
                            <option value="А4">А4</option>
                            <option value="А3">А3</option>
                            <option value="А2">А2</option>
                            <option value="А1">А1</option>
                            <option value="А0">А0</option>
                        </select>
                    </div>
                    <div class="form-group select-wrapper">
                        <label>Тип печати</label>
                        <select class="compact-select" id="typeSelect">
                            <option value="чб">Чёрно-белая (чертеж)</option>
                            <option value="цвет">Цветная (линии)</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Количество</label>
                        <input type="number" id="quantityInput" class="compact-input" min="1" value="1">
                    </div>
                </div>
                <div class="additional-options">
                    <div class="checkbox-wrapper">
                        <input type="checkbox" id="foldingCheckbox">
                        <label for="foldingCheckbox">Фальцовка (складывание)</label>
                    </div>
                    <div class="hint">Фальцовка применяется к форматам А3 и крупнее</div>
                </div>
                <div class="price-summary">
                    <div class="price-per-item">
                        <span class="label">Цена за 1 ед.</span>
                        <span class="value" id="pricePerUnit">— <small>₽</small></span>
                    </div>
                    <div class="price-details">
                        <div class="detail-row selected-options">
                            <span>Параметры:</span>
                            <span id="selectedOptions">—</span>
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
        const typeSelect = document.getElementById('typeSelect');
        const quantityInput = document.getElementById('quantityInput');
        const foldingCheckbox = document.getElementById('foldingCheckbox');
        const pricePerUnitSpan = document.getElementById('pricePerUnit');
        const finalTotalSpan = document.getElementById('finalTotal');
        const selectedOptionsSpan = document.getElementById('selectedOptions');

        // ----------------------------------------------------------
        // Основная функция расчёта
        // ----------------------------------------------------------
        function calculate() {
            const qtyRaw = quantityInput.value.trim();
            let qty = (qtyRaw === '' || isNaN(parseInt(qtyRaw, 10))) ? 0 : parseInt(qtyRaw, 10);
            
            if (qty === 0) {
                pricePerUnitSpan.innerHTML = '— <small>₽</small>';
                finalTotalSpan.textContent = '— ₽';
                selectedOptionsSpan.textContent = '—';
                hideWarning();
                return;
            }

            const format = formatSelect.value;
            const type = typeSelect.value;
            const isFoldingChecked = foldingCheckbox.checked;

            // Формируем поисковые названия
            let printSearchName = '';
            let foldingSearchName = '';

            if (format === 'А4' || format === 'А3') {
                // Для А4/А3 есть разделение на Ч/Б и Цвет
                const typePart = type === 'чб' ? 'Ч/Б' : 'Цвет';
                printSearchName = `Печать ${format} ${typePart}`;
                if (format === 'А3') foldingSearchName = 'Фальцовка А3';
            } else {
                // Для А2/А1/А0 — одно название без разделения
                printSearchName = `Печать ${format}`;
                foldingSearchName = `Фальцовка ${format}`;
            }

            // Получаем цену печати
            const printPrice = getBasePrice(products, printSearchName);

            if (printPrice === 0) {
                showWarning(`Цена не найдена: "${printSearchName}"`);
                pricePerUnitSpan.innerHTML = '0 <small>₽</small>';
                finalTotalSpan.textContent = '0 ₽';
                selectedOptionsSpan.textContent = '—';
                return;
            }

            hideWarning();

            // Получаем цену фальцовки (если выбрана и формат ≠ А4)
            let foldingPrice = 0;
            if (isFoldingChecked && format !== 'А4' && foldingSearchName) {
                foldingPrice = getBasePrice(products, foldingSearchName);
            }

            // Итоговый расчёт
            const unitPrice = printPrice + foldingPrice;
            const total = qty * unitPrice;

            // Обновление UI
            pricePerUnitSpan.innerHTML = unitPrice.toLocaleString() + ' <small>₽</small>';
            finalTotalSpan.textContent = total.toLocaleString() + ' ₽';

            // Формирование строки параметров
            const typeLabel = type === 'чб' ? 'Ч/Б' : 'Цвет';
            let optionsList = [];
            if (isFoldingChecked && foldingPrice > 0) optionsList.push('фальцовка');
            const extraStr = optionsList.length ? ` (${optionsList.join(', ')})` : '';
            selectedOptionsSpan.textContent = `${format} ${typeLabel}${extraStr}`;
        }

        // ----------------------------------------------------------
        // Вспомогательные функции для предупреждений
        // ----------------------------------------------------------
        function showWarning(message) {
            let warningDiv = container.querySelector('.price-warning');
            if (!warningDiv) {
                warningDiv = document.createElement('div');
                warningDiv.className = 'price-warning';
                container.querySelector('.price-details').appendChild(warningDiv);
            }
            warningDiv.textContent = `⚠️ ${message}`;
            warningDiv.style.display = 'block';
        }

        function hideWarning() {
            const warningDiv = container.querySelector('.price-warning');
            if (warningDiv) warningDiv.style.display = 'none';
        }

        // ----------------------------------------------------------
        // Валидация количества
        // ----------------------------------------------------------
        function validateQuantity() {
            const qtyRaw = quantityInput.value.trim();
            if (qtyRaw !== '' && !isNaN(parseInt(qtyRaw, 10))) {
                let qty = parseInt(qtyRaw, 10);
                if (qty < 1) qty = 1;
                if (qty > 100000) qty = 100000;
                if (String(qty) !== qtyRaw) {
                    quantityInput.value = qty;
                    quantityInput.style.borderColor = '#D10808';
                    setTimeout(() => quantityInput.style.borderColor = '', 800);
                }
            }
            calculate();
        }

        // ----------------------------------------------------------
        // Обработчики событий
        // ----------------------------------------------------------
        let debounceTimer;

        formatSelect.addEventListener('change', () => {
            // Блокировка фальцовки для А4
            const isA4 = formatSelect.value === 'А4';
            if (foldingCheckbox) {
                foldingCheckbox.disabled = isA4;
                if (isA4) foldingCheckbox.checked = false;
            }
            calculate();
        });

        typeSelect.addEventListener('change', calculate);

        quantityInput.addEventListener('input', function() {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(calculate, 150);
        });

        quantityInput.addEventListener('blur', validateQuantity);

        if (foldingCheckbox) {
            foldingCheckbox.addEventListener('change', calculate);
        }

        // Первоначальный расчёт
        calculate();
    }

    // --------------------------------------------------------------
    // Автоинициализация и регистрация
    // --------------------------------------------------------------
    function autoInit() {
        const container = document.getElementById('drawings-calculator-container');
        if (container) window.initDrawingsCalculator(container);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', autoInit);
    } else {
        autoInit();
    }

    if (typeof window !== 'undefined') {
        window._calcRegistry = window._calcRegistry || {};
        window._calcRegistry['drawings.js'] = window.initDrawingsCalculator;
    }
})();