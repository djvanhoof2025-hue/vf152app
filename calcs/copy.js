// copy.js – калькулятор ксерокопий (с опцией заливки более 20%)
(function() {
    'use strict';
    const API_URL = '../api/products';

    // Коэффициенты для диапазонов количества (относительно цены 1–10 шт)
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

    // Поиск продукта в базе данных
    function findProduct(products, searchName) {
        const normSearch = normalize(searchName);
        return products.find(item => {
            const normName = normalize(item.name);
            return normName.includes(normSearch);
        });
    }

    // Получение базовой цены для ксерокопии
    function getBasePrice(products, format, printType) {
        // Формируем название для поиска: "Ксерокопия А4 ЧБ односторонняя"
        const searchName = `Ксерокопия ${format} ${printType}`;
        const product = findProduct(products, searchName);
        
        if (product) {
            return Number(product.price);
        }
        
        // Альтернативный поиск с более коротким названием
        const altSearchName = `Ксерокопия ${format} ${printType}`;
        const altProduct = findProduct(products, altSearchName);
        
        return altProduct ? Number(altProduct.price) : 0;
    }

    // Форматирование типа печати для отображения
    function formatPrintType(printType) {
        const types = {
            'ЧБ односторонняя': 'Ч/б односторонняя (1+0)',
            'ЧБ двусторонняя': 'Ч/б двусторонняя (1+1)',
            'цветная односторонняя': 'Цветная односторонняя (4+0)',
            'цветная двусторонняя': 'Цветная двусторонняя (4+4)'
        };
        return types[printType] || printType;
    }

    // Глобальная функция инициализации
    window.initCopyCalculator = async function(container) {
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
                            <option value="А4">А4 (21×30)</option>
                            <option value="А3">А3 (30×42)</option>
                        </select>
                    </div>
                    <div class="form-group select-wrapper">
                        <label>Тип печати</label>
                        <select class="compact-select" id="printTypeSelect">
                            <option value="ЧБ односторонняя">Ч/б односторонняя (1+0)</option>
                            <option value="ЧБ двусторонняя">Ч/б двусторонняя (1+1)</option>
                            <option value="цветная односторонняя">Цветная односторонняя (4+0)</option>
                            <option value="цветная двусторонняя">Цветная двусторонняя (4+4)</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Количество, шт (мин. 1)</label>
                        <input type="number" id="quantityInput" class="compact-input" min="1" max="10000" value="1" step="1">
                    </div>
                </div>
                
                <!-- Блок дополнительных опций -->
                <div class="additional-options">
                    <div class="checkbox-wrapper">
                        <input type="checkbox" id="highCoverageCheckbox">
                        <label for="highCoverageCheckbox">
                            Заливка более 20% (Фотографии, изображения)
                        </label>
                    </div>
                    <div class="hint">
                        При активной опции стоимость увеличивается на 50%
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
                            <span id="totalPrice">0 ₽</span>
                        </div>
                        <div class="detail-row" id="coverageRow" style="display: none;">
                            <span>Наценка за заливку >20% (+50%):</span>
                            <span id="coverageSurcharge">0 ₽</span>
                        </div>
                        <div class="detail-row total-row">
                            <span>ИТОГО:</span>
                            <span id="finalTotal">0 ₽</span>
                        </div>
                    </div>
                </div>
            </div>
        `;

        const formatSelect = document.getElementById('formatSelect');
        const printTypeSelect = document.getElementById('printTypeSelect');
        const quantityInput = document.getElementById('quantityInput');
        const highCoverageCheckbox = document.getElementById('highCoverageCheckbox');
        const pricePerUnitSpan = document.getElementById('pricePerUnit');
        const totalPriceSpan = document.getElementById('totalPrice');
        const finalTotalSpan = document.getElementById('finalTotal');
        const coverageRow = document.getElementById('coverageRow');
        const coverageSurchargeSpan = document.getElementById('coverageSurcharge');
        const selectedOptionsSpan = document.getElementById('selectedOptions');

        if (!formatSelect || !printTypeSelect || !quantityInput || !highCoverageCheckbox || 
            !pricePerUnitSpan || !totalPriceSpan || !finalTotalSpan || !selectedOptionsSpan) {
            console.error('Не найдены элементы калькулятора');
            return;
        }

        // Функция получения коэффициента
        function getCoefficient(qty) {
            for (let i = 0; i < quantityRanges.length; i++) {
                const range = quantityRanges[i];
                if (qty >= range.min && qty <= range.max) {
                    return range.coeff;
                }
            }
            return 1.0;
        }

        // Функция обновления выбранных параметров
        function updateSelectedOptions() {
            const format = formatSelect.value;
            const printType = printTypeSelect.value;
            const formattedPrintType = formatPrintType(printType);
            selectedOptionsSpan.textContent = `${format}, ${formattedPrintType}`;
        }

        function updatePrices() {
            // Получаем и нормализуем количество
            let qty = parseInt(quantityInput.value, 10);
            if (isNaN(qty) || qty < 1) qty = 1;
            if (qty > 10000) qty = 10000;
            
            const format = formatSelect.value;
            const printType = printTypeSelect.value;
            const isHighCoverage = highCoverageCheckbox.checked;
            
            // Обновляем отображение выбранных параметров
            updateSelectedOptions();
            
            // Получаем базовую цену
            let basePrice = getBasePrice(products, format, printType);
            
            // Проверяем, что basePrice - число
            if (isNaN(basePrice)) {
                basePrice = 0;
            }
            
            // Показываем предупреждение если цена 0
            const warningDiv = container.querySelector('.price-warning');
            if (basePrice === 0) {
                if (!warningDiv) {
                    const newWarning = document.createElement('div');
                    newWarning.className = 'price-warning';
                    newWarning.textContent = '⚠️ Цена для выбранного формата и типа печати не найдена';
                    const detailsBlock = container.querySelector('.price-details');
                    if (detailsBlock) detailsBlock.appendChild(newWarning);
                }
                pricePerUnitSpan.innerHTML = '0 <small>₽</small>';
                totalPriceSpan.textContent = '0 ₽';
                if (coverageRow) coverageRow.style.display = 'none';
                finalTotalSpan.textContent = '0 ₽';
                return;
            }
            
            // Удаляем предупреждение если оно есть
            if (warningDiv) {
                warningDiv.remove();
            }
            
            // Рассчитываем базовую цену с коэффициентом
            const coeff = getCoefficient(qty);
            let pricePerItem = Math.round(basePrice * coeff);
            let total = qty * pricePerItem;
            
            let coverageSurcharge = 0;
            
            // Если включена опция заливки более 20%, увеличиваем стоимость на 50%
            if (isHighCoverage) {
                coverageSurcharge = Math.round(total * 0.5);
                total = total + coverageSurcharge;
                // Цена за штуку с учётом наценки
                pricePerItem = Math.round(pricePerItem * 1.5);
                
                // Показываем строку с наценкой
                if (coverageRow && coverageSurchargeSpan) {
                    coverageRow.style.display = 'flex';
                    coverageSurchargeSpan.textContent = coverageSurcharge.toLocaleString() + ' ₽';
                }
            } else {
                // Скрываем строку с наценкой
                if (coverageRow) {
                    coverageRow.style.display = 'none';
                }
            }
            
            // Выводим результат
            pricePerUnitSpan.innerHTML = pricePerItem.toLocaleString() + ' <small>₽</small>';
            totalPriceSpan.textContent = (qty * Math.round(basePrice * coeff)).toLocaleString() + ' ₽';
            finalTotalSpan.textContent = total.toLocaleString() + ' ₽';
        }
        
        function validateAndUpdate() {
            let qty = parseInt(quantityInput.value, 10);
            let changed = false;
            
            if (isNaN(qty)) {
                qty = 1;
                changed = true;
            } else if (qty < 1) {
                qty = 1;
                changed = true;
            } else if (qty > 10000) {
                qty = 10000;
                changed = true;
            }
            
            if (changed) {
                quantityInput.value = qty;
                quantityInput.style.borderColor = '#D10808';
                setTimeout(function() {
                    quantityInput.style.borderColor = '';
                }, 800);
            }
            
            updatePrices();
        }
        
        // Обработчики событий
        formatSelect.addEventListener('change', validateAndUpdate);
        printTypeSelect.addEventListener('change', validateAndUpdate);
        highCoverageCheckbox.addEventListener('change', updatePrices);
        
        let debounceTimer;
        quantityInput.addEventListener('input', function() {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(updatePrices, 150);
        });
        
        quantityInput.addEventListener('blur', validateAndUpdate);
        quantityInput.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                validateAndUpdate();
            }
        });
        
        // Первоначальный расчёт
        validateAndUpdate();
    }

    // Регистрация для динамической загрузки в админке
    if (typeof window !== 'undefined') {
        window._calcRegistry = window._calcRegistry || {};
        window._calcRegistry['copy.js'] = window.initCopyCalculator;
    }

    // Автоматическая инициализация при загрузке на отдельной странице
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            const container = document.getElementById('copy-calculator-container');
            if (container) window.initCopyCalculator(container);
        });
    } else {
        const container = document.getElementById('copy-calculator-container');
        if (container) window.initCopyCalculator(container);
    }
})();