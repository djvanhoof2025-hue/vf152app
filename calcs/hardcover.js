// hardcover.js – калькулятор твёрдого переплёта / папки для дипломных
// с возможностью указания количества нанесений, замен каналов, количества файлов для подшивки
(function() {
    'use strict';

    const API_URL = '../api/products';

    // --------------------------------------------------------------
    // Диапазоны и коэффициенты
    // --------------------------------------------------------------
    const bindingRanges = {
        A5: [
            { min: 1, max: 2, coeff: 1.0 },
            { min: 3, max: 10, coeff: 1350/1490 },
            { min: 11, max: 999999, coeff: 1250/1490 }
        ],
        A4: [
            { min: 1, max: 2, coeff: 1.0 },
            { min: 3, max: 10, coeff: 890/990 },
            { min: 11, max: 999999, coeff: 800/990 }
        ],
        A4_album: [
            { min: 1, max: 2, coeff: 1.0 },
            { min: 3, max: 10, coeff: 1350/1490 },
            { min: 11, max: 999999, coeff: 1250/1490 }
        ],
        A3_album: [
            { min: 1, max: 2, coeff: 1.0 },
            { min: 3, max: 10, coeff: 1890/1990 },
            { min: 11, max: 999999, coeff: 1790/1990 }
        ]
    };

    const folderRanges = [
        { min: 1, max: 10, coeff: 1.0 },
        { min: 11, max: 999999, coeff: 420/490 }
    ];

    const coverPrintRanges = [
        { min: 1, max: 2, coeff: 1.0 },
        { min: 3, max: 10, coeff: 800/1050 },
        { min: 11, max: 999999, coeff: 700/1050 }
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

    // ИСПРАВЛЕННАЯ ФУНКЦИЯ ПОИСКА (точное совпадение приоритетнее)
    function findProduct(products, searchName) {
        const normSearch = normalize(searchName);
        
        // Сначала ищем точное совпадение
        let exactMatch = products.find(item => normalize(item.name) === normSearch);
        if (exactMatch) return exactMatch;
        
        // Если точного нет, ищем частичное совпадение
        const matches = products.filter(item => normalize(item.name).includes(normSearch));
        if (matches.length === 0) return null;
        
        // Сортируем по длине названия (чем короче, тем выше приоритет)
        matches.sort((a, b) => a.name.length - b.name.length);
        return matches[0];
    }

    function getCoefficient(ranges, qty) {
        for (let i = 0; i < ranges.length; i++) {
            if (qty >= ranges[i].min && qty <= ranges[i].max) return ranges[i].coeff;
        }
        return 1.0;
    }

    // ИСПРАВЛЕННАЯ ФУНКЦИЯ (использует улучшенный findProduct)
    function getBasePrice(products, productName) {
        const product = findProduct(products, productName);
        return product ? Number(product.price) : 0;
    }

    // --------------------------------------------------------------
    // Основная функция
    // --------------------------------------------------------------
    window.initHardcoverCalculator = async function(container) {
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
                        <label>Тип работы</label>
                        <select class="compact-select" id="workTypeSelect">
                            <option value="hardcover">Твёрдый переплёт (металлический канал)</option>
                            <option value="folder">Папка для дипломных работ</option>
                        </select>
                    </div>
                    <div class="form-group select-wrapper">
                        <label>Формат</label>
                        <select class="compact-select" id="formatSelect"></select>
                    </div>
                    <div class="form-group">
                        <label>Количество экземпляров</label>
                        <input type="number" id="quantityInput" class="compact-input" min="1" value="1" step="1" placeholder="от 1">
                    </div>
                </div>

                <div class="additional-options" id="optionsContainer">
                    <!-- Опции будут динамически меняться -->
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

        // Добавляем стили для разделения строк
        if (!document.querySelector('#hardcover-inline-styles')) {
            const style = document.createElement('style');
            style.id = 'hardcover-inline-styles';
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
                    flex-wrap: wrap;
                }
                .checkbox-wrapper label {
                    cursor: pointer;
                }
            `;
            document.head.appendChild(style);
        }

        const workTypeSelect = document.getElementById('workTypeSelect');
        const formatSelect = document.getElementById('formatSelect');
        const quantityInput = document.getElementById('quantityInput');
        const optionsContainer = document.getElementById('optionsContainer');
        const pricePerUnitSpan = document.getElementById('pricePerUnit');
        const totalPriceSpan = document.getElementById('totalPrice');
        const finalTotalSpan = document.getElementById('finalTotal');
        const selectedOptionsSpan = document.getElementById('selectedOptions');

        if (!workTypeSelect || !formatSelect || !quantityInput || !optionsContainer ||
            !pricePerUnitSpan || !totalPriceSpan || !finalTotalSpan || !selectedOptionsSpan) {
            console.error('Не найдены элементы калькулятора');
            return;
        }

        // ----------------------------------------------------------
        // Обновление списка форматов
        // ----------------------------------------------------------
        function updateFormatOptions() {
            const workType = workTypeSelect.value;
            const currentValue = formatSelect.value;
            let newOptions = [];

            if (workType === 'hardcover') {
                newOptions = [
                    { value: 'A5', label: 'А5' },
                    { value: 'A4', label: 'А4' },
                    { value: 'A4_album', label: 'А4 альбомный' },
                    { value: 'A3_album', label: 'А3 альбомный' }
                ];
            } else {
                newOptions = [{ value: 'A4', label: 'А4' }];
            }

            formatSelect.innerHTML = '';
            newOptions.forEach(opt => {
                const option = document.createElement('option');
                option.value = opt.value;
                option.textContent = opt.label;
                formatSelect.appendChild(option);
            });

            if (!newOptions.some(opt => opt.value === currentValue)) {
                formatSelect.value = newOptions[0].value;
            } else {
                formatSelect.value = currentValue;
            }
        }

        // ----------------------------------------------------------
        // Обновление панели опций
        // ----------------------------------------------------------
        function updateOptionsPanel() {
            const workType = workTypeSelect.value;
            if (workType === 'hardcover') {
                optionsContainer.innerHTML = `
                    <div class="option-row">
                        <div class="checkbox-wrapper">
                            <input type="checkbox" id="coverPrintCheckbox">
                            <label for="coverPrintCheckbox">Нанесение на обложку</label>
                            <span style="margin-left: 8px; font-size: 12px; color: #666;">кол-во нанесений</span>
                            <input type="number" id="coverPrintCount" class="compact-input" min="1" value="1" step="1" style="width: 80px; margin-left: 12px;" disabled>
                        </div>
                    </div>
                    <div class="option-row">
                        <div class="checkbox-wrapper">
                            <input type="checkbox" id="channelReplaceCheckbox">
                            <label for="channelReplaceCheckbox">Замена канала</label>
                            <span style="margin-left: 8px; font-size: 12px; color: #666;">кол-во каналов</span>
                            <input type="number" id="channelReplaceCount" class="compact-input" min="1" value="1" step="1" style="width: 80px; margin-left: 12px;" disabled>
                        </div>
                    </div>
                    <div class="option-row">
                        <div class="checkbox-wrapper">
                            <input type="checkbox" id="fileBindCheckbox">
                            <label for="fileBindCheckbox">Подшивка файлов (мультифоры)</label>
                            <span style="margin-left: 8px; font-size: 12px; color: #666;">кол-во файлов</span>
                            <input type="number" id="fileBindCount" class="compact-input" min="1" value="1" step="1" style="width: 80px; margin-left: 12px;" disabled>
                        </div>
                    </div>
                    <div class="option-row">
                        <div class="checkbox-wrapper">
                            <input type="checkbox" id="envelopeCheckbox">
                            <label for="envelopeCheckbox">Вклейка конверта</label>
                        </div>
                    </div>
                `;
            } else {
                optionsContainer.innerHTML = `
                    <div class="option-row">
                        <div class="checkbox-wrapper">
                            <input type="checkbox" id="coverPrintCheckbox">
                            <label for="coverPrintCheckbox">Нанесение на обложку</label>
                            <span style="margin-left: 8px; font-size: 12px; color: #666;">кол-во нанесений</span>
                            <input type="number" id="coverPrintCount" class="compact-input" min="1" value="1" step="1" style="width: 80px; margin-left: 12px;" disabled>
                        </div>
                    </div>
                    <div class="option-row">
                        <div class="checkbox-wrapper">
                            <input type="checkbox" id="fileBindCheckbox">
                            <label for="fileBindCheckbox">Подшивка файлов (мультифоры)</label>
                            <span style="margin-left: 8px; font-size: 12px; color: #666;">кол-во файлов</span>
                            <input type="number" id="fileBindCount" class="compact-input" min="1" value="1" step="1" style="width: 80px; margin-left: 12px;" disabled>
                        </div>
                    </div>
                   <div class="option-row">
                        <div class="checkbox-wrapper">
                            <input type="checkbox" id="holesStitchCheckbox">
                            <label for="holesStitchCheckbox">Сделать отверстия и сшить</label>
                        </div>
                    </div>
                    <div class="option-row">
                        <div class="checkbox-wrapper">
                            <input type="checkbox" id="envelopeCheckbox">
                            <label for="envelopeCheckbox">Вклейка конверта</label>
                        </div>
                    </div>
                `;
            }
            attachControlsListeners();
        }

        // Привязка обработчиков
        function attachControlsListeners() {
            const coverPrintCheckbox = document.getElementById('coverPrintCheckbox');
            const coverPrintCount = document.getElementById('coverPrintCount');
            const channelReplaceCheckbox = document.getElementById('channelReplaceCheckbox');
            const channelReplaceCount = document.getElementById('channelReplaceCount');
            const fileBindCheckbox = document.getElementById('fileBindCheckbox');
            const fileBindCount = document.getElementById('fileBindCount');
            const holesStitch = document.getElementById('holesStitchCheckbox');
            const envelope = document.getElementById('envelopeCheckbox');

            function setupQuantityField(checkbox, countField) {
                if (!checkbox || !countField) return;
                checkbox.addEventListener('change', () => {
                    if (checkbox.checked) {
                        countField.disabled = false;
                        if (countField.value === '' || parseInt(countField.value, 10) < 1) {
                            countField.value = 1;
                        }
                    } else {
                        countField.disabled = true;
                        countField.value = '';
                    }
                    updatePrices();
                });
                countField.addEventListener('input', () => {
                    let val = countField.value.trim();
                    if (val === '') {
                        updatePrices();
                        return;
                    }
                    let num = parseInt(val, 10);
                    if (isNaN(num) || num < 1) {
                        countField.value = 1;
                    }
                    updatePrices();
                });
                countField.addEventListener('blur', () => {
                    if (countField.value.trim() === '') {
                        countField.value = '';
                    } else {
                        let num = parseInt(countField.value, 10);
                        if (isNaN(num) || num < 1) countField.value = 1;
                    }
                    updatePrices();
                });
            }

            setupQuantityField(coverPrintCheckbox, coverPrintCount);
            setupQuantityField(channelReplaceCheckbox, channelReplaceCount);
            setupQuantityField(fileBindCheckbox, fileBindCount);

            if (holesStitch) holesStitch.addEventListener('change', updatePrices);
            if (envelope) envelope.addEventListener('change', updatePrices);
        }

        // ----------------------------------------------------------
        // Расчёт цен
        // ----------------------------------------------------------
        function getBindingPrice(workType, format, qty) {
            if (workType === 'hardcover') {
                let basePrice = 0;
                let ranges = null;
                if (format === 'A5') {
                    basePrice = getBasePrice(products, 'Твёрдый переплёт А5');
                    ranges = bindingRanges.A5;
                } else if (format === 'A4') {
                    basePrice = getBasePrice(products, 'Твёрдый переплёт А4');
                    ranges = bindingRanges.A4;
                } else if (format === 'A4_album') {
                    basePrice = getBasePrice(products, 'Твёрдый переплёт А4 альбомный');
                    ranges = bindingRanges.A4_album;
                } else if (format === 'A3_album') {
                    basePrice = getBasePrice(products, 'Твёрдый переплёт А3 альбомный');
                    ranges = bindingRanges.A3_album;
                }
                if (basePrice === 0) return 0;
                const coeff = getCoefficient(ranges, qty);
                return Math.round(basePrice * coeff);
            } else {
                const basePrice = getBasePrice(products, 'Папка для дипломных работ');
                if (basePrice === 0) return 0;
                const coeff = getCoefficient(folderRanges, qty);
                return Math.round(basePrice * coeff);
            }
        }

        function getCoverPrintPrice(qty) {
            const basePrice = getBasePrice(products, 'Нанесение на обложку');
            if (basePrice === 0) return 0;
            const coeff = getCoefficient(coverPrintRanges, qty);
            return Math.round(basePrice * coeff);
        }

        function getFixedPrice(serviceName) {
            return getBasePrice(products, serviceName);
        }

        function getFilePrice() {
            return getBasePrice(products, 'Файл А4');
        }

        function updatePrices() {
            const qtyRaw = quantityInput.value.trim();
            let qty = (qtyRaw === '' || isNaN(parseInt(qtyRaw, 10))) ? 0 : parseInt(qtyRaw, 10);

            if (qty === 0) {
                pricePerUnitSpan.innerHTML = '— <small>₽</small>';
                totalPriceSpan.textContent = '— ₽';
                finalTotalSpan.textContent = '— ₽';
                selectedOptionsSpan.textContent = '—';
                return;
            }

            const workType = workTypeSelect.value;
            const format = formatSelect.value;

            const coverPrintCheckbox = document.getElementById('coverPrintCheckbox');
            const coverPrintCount = document.getElementById('coverPrintCount');
            const channelReplaceCheckbox = document.getElementById('channelReplaceCheckbox');
            const channelReplaceCount = document.getElementById('channelReplaceCount');
            const fileBindCheckbox = document.getElementById('fileBindCheckbox');
            const fileBindCount = document.getElementById('fileBindCount');
            const holesStitch = document.getElementById('holesStitchCheckbox');
            const envelope = document.getElementById('envelopeCheckbox');

            const withCoverPrint = coverPrintCheckbox ? coverPrintCheckbox.checked : false;
            let coverPrintQty = 0;
            if (withCoverPrint && coverPrintCount) {
                const val = coverPrintCount.value.trim();
                coverPrintQty = (val === '') ? 0 : (parseInt(val, 10) || 0);
            }

            const withChannelReplace = (channelReplaceCheckbox ? channelReplaceCheckbox.checked : false) && workType === 'hardcover';
            let channelReplaceQty = 0;
            if (withChannelReplace && channelReplaceCount) {
                const val = channelReplaceCount.value.trim();
                channelReplaceQty = (val === '') ? 0 : (parseInt(val, 10) || 0);
            }

            const withFileBind = fileBindCheckbox ? fileBindCheckbox.checked : false;
            let fileBindQty = 0;
            if (withFileBind && fileBindCount) {
                const val = fileBindCount.value.trim();
                fileBindQty = (val === '') ? 0 : (parseInt(val, 10) || 0);
            }

            const withHolesStitch = holesStitch ? holesStitch.checked : false;
            const withEnvelope = envelope ? envelope.checked : false;

            let mainPrice = getBindingPrice(workType, format, qty);
            if (mainPrice === 0) {
                pricePerUnitSpan.innerHTML = '0 <small>₽</small>';
                totalPriceSpan.textContent = '0 ₽';
                finalTotalSpan.textContent = '0 ₽';
                selectedOptionsSpan.textContent = 'Цена не найдена в БД';
                return;
            }

            let coverPrintTotal = 0;
            if (withCoverPrint && coverPrintQty > 0) {
                const pricePerOne = getCoverPrintPrice(qty);
                if (pricePerOne === 0) {
                    pricePerUnitSpan.innerHTML = '0 <small>₽</small>';
                    totalPriceSpan.textContent = '0 ₽';
                    finalTotalSpan.textContent = '0 ₽';
                    selectedOptionsSpan.textContent = 'Цена нанесения на обложку не найдена';
                    return;
                }
                coverPrintTotal = pricePerOne * coverPrintQty;
            }

            let channelReplaceTotal = 0;
            if (withChannelReplace && channelReplaceQty > 0) {
                channelReplaceTotal = Math.round(mainPrice * 0.5) * channelReplaceQty;
            }

            let fileBindTotal = 0;
            if (withFileBind && fileBindQty > 0) {
                const filePrice = getFilePrice();
                if (filePrice === 0) {
                    pricePerUnitSpan.innerHTML = '0 <small>₽</small>';
                    totalPriceSpan.textContent = '0 ₽';
                    finalTotalSpan.textContent = '0 ₽';
                    selectedOptionsSpan.textContent = 'Цена файла А4 не найдена в БД';
                    return;
                }
                const firstFileCost = getFixedPrice('Подшивка файла (мультифоры)');
                if (firstFileCost === 0) {
                    pricePerUnitSpan.innerHTML = '0 <small>₽</small>';
                    totalPriceSpan.textContent = '0 ₽';
                    finalTotalSpan.textContent = '0 ₽';
                    selectedOptionsSpan.textContent = 'Цена подшивки файлов не найдена';
                    return;
                }
                if (fileBindQty === 1) {
                    fileBindTotal = firstFileCost;
                } else {
                    fileBindTotal = firstFileCost + (fileBindQty - 1) * filePrice;
                }
            }

            let holesStitchPrice = 0;
            if (workType === 'folder' && withHolesStitch) {
                holesStitchPrice = getFixedPrice('Сделать отверстия и сшить');
                if (holesStitchPrice === 0) {
                    pricePerUnitSpan.innerHTML = '0 <small>₽</small>';
                    totalPriceSpan.textContent = '0 ₽';
                    finalTotalSpan.textContent = '0 ₽';
                    selectedOptionsSpan.textContent = 'Цена услуги "Сделать отверстия и сшить" не найдена';
                    return;
                }
            }

            let envelopePrice = 0;
            if (withEnvelope) {
                envelopePrice = getFixedPrice('Вклейка конверта');
                if (envelopePrice === 0) {
                    pricePerUnitSpan.innerHTML = '0 <small>₽</small>';
                    totalPriceSpan.textContent = '0 ₽';
                    finalTotalSpan.textContent = '0 ₽';
                    selectedOptionsSpan.textContent = 'Цена вклейки конверта не найдена';
                    return;
                }
            }

            const pricePerItem = mainPrice + coverPrintTotal + channelReplaceTotal + fileBindTotal + holesStitchPrice + envelopePrice;
            const total = qty * pricePerItem;

            pricePerUnitSpan.innerHTML = pricePerItem.toLocaleString() + ' <small>₽</small>';
            totalPriceSpan.textContent = total.toLocaleString() + ' ₽';
            finalTotalSpan.textContent = total.toLocaleString() + ' ₽';

            let optionsList = [];
            if (withCoverPrint && coverPrintQty > 0) optionsList.push(`нанесение (${coverPrintQty})`);
            if (workType === 'hardcover' && withChannelReplace && channelReplaceQty > 0) optionsList.push(`замена канала (${channelReplaceQty})`);
            if (workType === 'folder' && withHolesStitch) optionsList.push('отверстия+сшив');
            if (withFileBind && fileBindQty > 0) optionsList.push(`подшивка (${fileBindQty} файл.)`);
            if (withEnvelope) optionsList.push('конверт');
            let extraStr = optionsList.length ? ` (${optionsList.join(', ')})` : '';
            let formatName = '';
            if (format === 'A5') formatName = 'А5';
            else if (format === 'A4') formatName = 'А4';
            else if (format === 'A4_album') formatName = 'А4 альбомный';
            else if (format === 'A3_album') formatName = 'А3 альбомный';
            selectedOptionsSpan.textContent = `${formatName}${extraStr}`;
        }

        function validateAndUpdate() {
            const qtyRaw = quantityInput.value.trim();
            if (qtyRaw !== '' && !isNaN(parseInt(qtyRaw, 10))) {
                let qty = parseInt(qtyRaw, 10);
                if (qty < 1) qty = 1;
                if (qty > 10000) qty = 10000;
                if (qty != qtyRaw) {
                    quantityInput.value = qty;
                    quantityInput.style.borderColor = '#D10808';
                    setTimeout(() => quantityInput.style.borderColor = '', 800);
                }
            }
            updatePrices();
        }

        // Обработчики
        workTypeSelect.addEventListener('change', () => {
            updateFormatOptions();
            updateOptionsPanel();
            updatePrices();
        });
        formatSelect.addEventListener('change', updatePrices);
        quantityInput.addEventListener('input', function() {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => updatePrices(), 150);
        });
        quantityInput.addEventListener('blur', validateAndUpdate);

        let debounceTimer;

        updateFormatOptions();
        updateOptionsPanel();
        updatePrices();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            const container = document.getElementById('hardcover-calculator-container');
            if (container) window.initHardcoverCalculator(container);
        });
    } else {
        const container = document.getElementById('hardcover-calculator-container');
        if (container) window.initHardcoverCalculator(container);
    }

    if (typeof window !== 'undefined') {
        window._calcRegistry = window._calcRegistry || {};
        window._calcRegistry['hardcover.js'] = window.initHardcoverCalculator;
    }
})();