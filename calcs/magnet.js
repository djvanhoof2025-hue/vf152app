// test.js – универсальный калькулятор виниловых магнитов
// Работает и как модуль (import), и как обычный скрипт (script src)

(function() {
    const API_URL = '../api/products';
    
    // Глобальная функция, которую будет вызывать import()
    window.initMagnetCalculator = async function(container) {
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
                <div class="price-calculator-compact" style="border-color: #D10808; text-align:center; padding: 32px;">
                    <div style="font-size: 2rem; margin-bottom: 12px;">⚠️</div>
                    <div style="color: #D10808; font-weight: 600; margin-bottom: 12px;">Не удалось загрузить данные</div>
                    <div style="font-size: 0.9rem; margin-bottom: 20px;">${err.message}</div>
                    <button onclick="location.reload()" style="background: #3D3D3D; color: white; border: none; padding: 10px 24px; border-radius: 6px; cursor: pointer;">⟳ Повторить</button>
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
                        <label>Размер, мм</label>
                        <select class="compact-select" id="sizeSelect">
                            <option value="90x50">90×50</option>
                            <option value="100x70">100×70</option>
                            <option value="50x50">50×50</option>
                            <option value="70x50">70×50</option>
                        </select>
                    </div>

                    <div class="form-group">
                        <label>Количество, шт (мин. 10)</label>
                        <input type="number" id="quantityInput" class="compact-input" min="10" max="10000" value="10" step="1">
                    </div>
                </div>

                <div class="options-panel">
                    <div class="option-group">
                        <label for="roundingSelect">Скругление углов:</label>
                        <select id="roundingSelect" class="compact-select option-select">
                            <option value="without">Без скругления</option>
                            <option value="with">Со скруглением</option>
                        </select>
                    </div>

                    <div class="option-group">
                        <label for="laminationSelect">Ламинация:</label>
                        <select id="laminationSelect" class="compact-select option-select">
                            <option value="glossy" selected>Глянцевая</option>
                            <option value="matte">Матовая</option>
                        </select>
                    </div>
                </div>

                <div class="price-summary" id="priceSummary">
                    <div class="price-per-item">
                        <span class="label">Цена за штуку</span>
                        <span class="value" id="pricePerUnit">— <small>₽</small></span>
                    </div>
                    
                    <div class="price-details" id="priceDetails">
                        <div class="detail-row">
                            <span>Стоимость тиража (основа):</span>
                            <span id="baseTotal">0 ₽</span>
                        </div>
                        <div class="detail-row">
                            <span>Скругление углов:</span>
                            <span id="roundingStatus">Без скругления</span>
                        </div>
                        <div class="detail-row">
                            <span>Ламинация:</span>
                            <span id="laminationType">Глянцевая</span>
                        </div>
                        <div class="detail-row total-row">
                            <span>ИТОГО:</span>
                            <span id="finalTotal">0 ₽</span>
                        </div>
                    </div>
                </div>
            </div>
        `;

        const sizeSelect = container.querySelector('#sizeSelect');
        const quantityInput = container.querySelector('#quantityInput');
        const roundingSelect = container.querySelector('#roundingSelect');
        const laminationSelect = container.querySelector('#laminationSelect');
        const pricePerUnitSpan = container.querySelector('#pricePerUnit');
        const baseTotalSpan = container.querySelector('#baseTotal');
        const roundingStatusSpan = container.querySelector('#roundingStatus');
        const laminationTypeSpan = container.querySelector('#laminationType');
        const finalTotalSpan = container.querySelector('#finalTotal');

        // Функция для получения корректного количества (без изменения поля ввода)
        function getValidQuantity() {
            let val = parseInt(quantityInput.value, 10);
            if (isNaN(val)) return 10;
            if (val < 10) return 10;
            if (val > 10000) return 10000;
            return val;
        }

        // Функция для проверки и исправления значения (только при потере фокуса)
        function validateAndFixQuantity() {
            let val = parseInt(quantityInput.value, 10);
            let changed = false;
            
            if (isNaN(val)) {
                quantityInput.value = 10;
                changed = true;
            } else if (val < 10) {
                quantityInput.value = 10;
                changed = true;
            } else if (val > 10000) {
                quantityInput.value = 10000;
                changed = true;
            }
            
            if (changed) {
                quantityInput.style.borderColor = '#D10808';
                setTimeout(() => quantityInput.style.borderColor = '', 800);
            }
            
            return parseInt(quantityInput.value, 10);
        }

        // Функция обновления цен (использует текущее значение из поля)
        function updatePrices() {
            // Получаем текущее значение (может быть невалидным, например "1" или "abc")
            const rawValue = quantityInput.value;
            let qty = parseInt(rawValue, 10);
            
            // Если введено не число или пусто, используем 10 для расчёта, но НЕ меняем поле
            if (isNaN(qty) || rawValue === '') {
                qty = 10;
            } else {
                // Для расчёта используем ограниченное значение, но поле не меняем
                if (qty < 10) qty = 10;
                if (qty > 10000) qty = 10000;
            }
            
            const size = sizeSelect.value;
            const roundingType = roundingSelect.value;
            const laminationTypeVal = laminationSelect.value;

            const pricePerItem = getBasePricePerItem(products, size, qty);
            const baseTotalRaw = pricePerItem * qty;
            const roundingCost = getRoundingPrice(products, roundingType);
            const laminationCost = getLaminationPrice(products, laminationTypeVal);
            const finalTotal = baseTotalRaw + roundingCost + laminationCost;

            const roundingText = roundingSelect.options[roundingSelect.selectedIndex].text;
            const laminationText = laminationSelect.options[laminationSelect.selectedIndex].text;
            roundingStatusSpan.textContent = roundingText;
            laminationTypeSpan.textContent = laminationText;

            if (pricePerItem === 0) {
                pricePerUnitSpan.innerHTML = '0 <small>₽</small>';
                baseTotalSpan.textContent = '0 ₽';
                finalTotalSpan.textContent = '0 ₽';
                let warningDiv = container.querySelector('.price-warning');
                if (!warningDiv) {
                    const detailsBlock = container.querySelector('#priceDetails');
                    warningDiv = document.createElement('div');
                    warningDiv.className = 'price-warning';
                    warningDiv.textContent = '⚠️ Цена для выбранного размера не найдена в базе';
                    detailsBlock.appendChild(warningDiv);
                }
            } else {
                const existingWarning = container.querySelector('.price-warning');
                if (existingWarning) existingWarning.remove();
                pricePerUnitSpan.innerHTML = pricePerItem.toLocaleString() + ' <small>₽</small>';
                baseTotalSpan.textContent = baseTotalRaw.toLocaleString() + ' ₽';
                finalTotalSpan.textContent = finalTotal.toLocaleString() + ' ₽';
            }
        }

        // Функция полного обновления с проверкой и исправлением
        function updatePricesAndFix() {
            validateAndFixQuantity();
            updatePrices();
        }

        let debounceTimer;
        function debouncedUpdate() {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => updatePrices(), 150);
        }

        sizeSelect.addEventListener('change', updatePricesAndFix);
        roundingSelect.addEventListener('change', updatePricesAndFix);
        laminationSelect.addEventListener('change', updatePricesAndFix);
        
        // При вводе - просто обновляем цены (без проверки)
        quantityInput.addEventListener('input', debouncedUpdate);
        
        // При потере фокуса - проверяем и исправляем значение, обновляем цены
        quantityInput.addEventListener('blur', () => {
            validateAndFixQuantity();
            updatePrices();
        });
        
        // При нажатии Enter - проверяем, исправляем и убираем фокус
        quantityInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                validateAndFixQuantity();
                updatePrices();
                quantityInput.blur();
            }
        });

        updatePrices();
    }

    // Вспомогательные функции (ваши, без изменений)
    const normalize = (s) => s.toString().toLowerCase()
        .replace(/[аa]/g, 'a')
        .replace(/[еe]/g, 'e')
        .replace(/[хx×]/g, 'x')
        .replace(/\s/g, '');

    const findProduct = (list, ...terms) => {
        const normTerms = terms.map(t => normalize(t));
        return list.find(item => {
            const normName = normalize(item.name);
            return normTerms.every(t => t === '' || normName.includes(t));
        });
    };

    const getMagnetPrice = (products, size) => {
        const sizeWithRussianX = size.replace('x', 'х');
        const product = findProduct(products, 'виниловый магнит', sizeWithRussianX);
        return product ? product.price : 0;
    };

    const getRoundingPrice = (products, type) => {
        if (type === 'without') return 0;
        const product = findProduct(products, 'скругление', 'углов');
        return product ? product.price : 0;
    };

    const getLaminationPrice = (products, type) => {
        const laminationType = type === 'glossy' ? 'глянцевая' : 'матовая';
        const product = findProduct(products, 'ламинация', laminationType);
        return product ? product.price : 0;
    };

    const quantityCoefficients = {
        10: 1.0,
        50: 0.325,
        100: 0.246,
        500: 0.181,
        1000: 0.158
    };
    const quantitySteps = [10, 50, 100, 500, 1000];

    const getBasePricePerItem = (products, size, qty) => {
        const basePriceForSize = getMagnetPrice(products, size);
        if (basePriceForSize === 0) return 0;
        let applicableQty = 10;
        for (let step of quantitySteps) {
            if (qty >= step) applicableQty = step;
        }
        const qtyCoeff = quantityCoefficients[applicableQty] || 1.0;
        return Math.round(basePriceForSize * qtyCoeff);
    };

    // Автоматическая инициализация для обычного скрипта
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            const container = document.getElementById('calculator-container');
            if (container) window.initMagnetCalculator(container);
        });
    } else {
        const container = document.getElementById('calculator-container');
        if (container) window.initMagnetCalculator(container);
    }
    // Регистрация для динамической загрузки в админке
    if (typeof window !== 'undefined') {
        window._calcRegistry = window._calcRegistry || {};
        window._calcRegistry['magnet.js'] = window.initMagnetCalculator;
    }
})(); // закрытие IIFE