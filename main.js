// State
var profiles = JSON.parse(localStorage.getItem('finance_profiles_list')) || ['Padrao'];
var currentProfile = localStorage.getItem('finance_current_profile') || 'Padrao';
var transactions = JSON.parse(localStorage.getItem('transactions_' + currentProfile)) || [];
var chartInstance = null;
var currentDate = new Date(); // Track current view date

// DOM Elements
var form = document.getElementById('transaction-form');
var balanceEl = document.getElementById('total-display');
var incomeEl = document.getElementById('income-display');
var expenseEl = document.getElementById('expense-display');
var prevBalanceEl = document.getElementById('previous-balance-display');
var listEl = document.getElementById('transactions-body');
var noTransactionsEl = document.getElementById('no-transactions');
var themeBtn = document.getElementById('theme-toggle');
var currentMonthDisplay = document.getElementById('current-month-display');
var prevMonthBtn = document.getElementById('prev-month');
var nextMonthBtn = document.getElementById('next-month');
var backupBtn = document.getElementById('backup-btn');
var restoreBtn = document.getElementById('restore-btn');
var restoreInput = document.getElementById('restore-input');
var pdfBtn = document.getElementById('pdf-btn');
var profileSelect = document.getElementById('profile-select');
var addProfileBtn = document.getElementById('add-profile-btn');
var deleteProfileBtn = document.getElementById('delete-profile-btn');

// Tab Navigation Elements
var tabButtons = document.querySelectorAll('.tab-btn');
var tabContents = document.querySelectorAll('.tab-content');

// Reports Elements
var reportMonthsSelect = document.getElementById('report-months');
var comparisonBody = document.getElementById('comparison-body');
var comparisonFooter = document.getElementById('comparison-footer');
var comparisonChartInstance = null;
var exportReportPdfBtn = document.getElementById('export-report-pdf-btn');


// Initialize
function init() {
    initChart();

    // Discovery: Find all profiles in localStorage
    for (var key in localStorage) {
        if (key.indexOf('transactions_') === 0) {
            var pName = key.replace('transactions_', '');
            if (profiles.indexOf(pName) === -1) {
                profiles.push(pName);
            }
        }
    }
    localStorage.setItem('finance_profiles_list', JSON.stringify(profiles));

    // Migration: Move old 'transactions' to 'transactions_Padrao' if 'Padrao' is empty
    if (currentProfile === 'Padrao' && transactions.length === 0) {
        var oldData = localStorage.getItem('transactions');
        if (oldData) {
            transactions = JSON.parse(oldData);
            localStorage.setItem('transactions_Padrao', oldData);
        }
    }

    updateProfileList();

    updateUI(); // This will render everything

    // Set default date to today for input
    var today = new Date();
    var dd = String(today.getDate()).padStart(2, '0');
    var mm = String(today.getMonth() + 1).padStart(2, '0'); //January is 0!
    var yyyy = today.getFullYear();
    var dateStr = yyyy + '-' + mm + '-' + dd;
    document.getElementById('date').value = dateStr;

    // Check system preference for theme
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        document.body.setAttribute('data-theme', 'dark');
        if (themeBtn) themeBtn.textContent = '☀️';
    }

    // Initialize tab navigation
    initTabNavigation();

    // Initialize comparison chart
    initComparisonChart();
}


function updateProfileList() {
    profileSelect.innerHTML = '';
    profiles.forEach(function (p) {
        var option = document.createElement('option');
        option.value = p;
        option.textContent = p;
        if (p === currentProfile) option.selected = true;
        profileSelect.appendChild(option);
    });
}

// Profile Management
profileSelect.addEventListener('change', function () {
    currentProfile = profileSelect.value;
    localStorage.setItem('finance_current_profile', currentProfile);
    transactions = JSON.parse(localStorage.getItem('transactions_' + currentProfile)) || [];
    updateUI();
});

addProfileBtn.addEventListener('click', function () {
    var name = prompt('Nome do novo perfil:');
    if (!name) return;

    name = name.trim();
    if (name === '') return;

    if (profiles.indexOf(name) !== -1) {
        alert('Este perfil já existe.');
        return;
    }

    profiles.push(name);
    localStorage.setItem('finance_profiles_list', JSON.stringify(profiles));

    currentProfile = name;
    localStorage.setItem('finance_current_profile', currentProfile);
    transactions = []; // New profile starts empty

    updateProfileList();
    updateUI();
});

deleteProfileBtn.addEventListener('click', function () {
    if (profiles.length <= 1) {
        alert('Não é possível excluir o único perfil existente.');
        return;
    }

    if (confirm('Tem certeza que deseja excluir o perfil "' + currentProfile + '" e TODOS os seus lançamentos?')) {
        var profileToDelete = currentProfile;

        // Remove from list
        profiles = profiles.filter(function (p) { return p !== profileToDelete; });
        localStorage.setItem('finance_profiles_list', JSON.stringify(profiles));

        // Remove data
        localStorage.removeItem('transactions_' + profileToDelete);

        // Switch to Padrao or first available
        currentProfile = profiles.indexOf('Padrao') !== -1 ? 'Padrao' : profiles[0];
        localStorage.setItem('finance_current_profile', currentProfile);

        transactions = JSON.parse(localStorage.getItem('transactions_' + currentProfile)) || [];

        updateProfileList();
        updateUI();
        alert('Perfil excluído com sucesso!');
    }
});

// Filter transactions by current month and year
function getFilteredTransactions() {
    var month = currentDate.getMonth();
    var year = currentDate.getFullYear();

    return transactions.filter(function (t) {
        var tDate = new Date(t.date + 'T00:00:00'); // Fix time zone issue
        return tDate.getMonth() === month && tDate.getFullYear() === year;
    });
}

function getPreviousTransactions() {
    // Get first day of current view month
    var firstDayOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);

    return transactions.filter(function (t) {
        var tDate = new Date(t.date + 'T00:00:00');
        return tDate < firstDayOfMonth;
    });
}

// Update UI
function updateUI() {
    updateMonthDisplay();
    var filtered = getFilteredTransactions();
    var previous = getPreviousTransactions();
    updateValues(filtered, previous);
    renderTransactions(filtered);
    updateChart(filtered);
}

function updateMonthDisplay() {
    var options = { month: 'long', year: 'numeric' };
    var dateStr = currentDate.toLocaleDateString('pt-BR', options);
    // Capitalize first letter
    currentMonthDisplay.textContent = dateStr.charAt(0).toUpperCase() + dateStr.slice(1);
}

function updateValues(filteredTransactions, previousTransactions) {
    // Calculate Previous Balance
    var prevIncome = previousTransactions
        .filter(function (t) { return t.type === 'income'; })
        .reduce(function (acc, t) { return acc + t.amount; }, 0);
    var prevExpense = previousTransactions
        .filter(function (t) { return t.type === 'expense'; })
        .reduce(function (acc, t) { return acc + t.amount; }, 0);
    var prevBalance = prevIncome - prevExpense;

    // Calculate Current Month Values
    var currentIncome = filteredTransactions
        .filter(function (t) { return t.type === 'income'; })
        .reduce(function (acc, t) { return acc + t.amount; }, 0);

    var currentExpense = filteredTransactions
        .filter(function (t) { return t.type === 'expense'; })
        .reduce(function (acc, t) { return acc + t.amount; }, 0);

    // Accumulated Total Balance = Previous Balance + (Current Income - Current Expense)
    var totalBalance = prevBalance + (currentIncome - currentExpense);

    // Update DOM
    prevBalanceEl.innerText = formatCurrency(prevBalance);
    balanceEl.innerText = formatCurrency(totalBalance);
    incomeEl.innerText = formatCurrency(currentIncome);
    expenseEl.innerText = formatCurrency(currentExpense);
}

function formatCurrency(num) {
    return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function renderTransactions(filteredTransactions) {
    listEl.innerHTML = '';

    if (filteredTransactions.length === 0) {
        noTransactionsEl.style.display = 'block';
        return;
    }

    noTransactionsEl.style.display = 'none';

    // Sort by date desc
    var sorted = filteredTransactions.slice().sort(function (a, b) { return new Date(b.date) - new Date(a.date); });

    sorted.forEach(function (transaction) {
        var row = document.createElement('tr');

        var cssClass = transaction.type === 'income' ? 'type-income' : 'type-expense';
        var sign = transaction.type === 'income' ? '+' : '-';

        // Added data-label attributes for mobile responsiveness via CSS
        row.innerHTML = ' <td data-label="Descrição">' + transaction.description + '</td>' +
            '<td data-label="Valor" class="' + cssClass + '">' + sign + ' ' + formatCurrency(transaction.amount) + '</td>' +
            '<td data-label="Data">' + formatDate(transaction.date) + '</td>' +
            '<td data-label="Tipo">' + (transaction.type === 'income' ? 'Entrada' : 'Saída') + '</td>' +
            '<td data-label="Ação">' +
            '<button class="delete-btn" onclick="removeTransaction(' + transaction.id + ')">&times;</button>' +
            '</td>';

        listEl.appendChild(row);
    });
}

function formatDate(dateStr) {
    var parts = dateStr.split('-');
    var year = parts[0];
    var month = parts[1];
    var day = parts[2];
    return day + '/' + month + '/' + year;
}

// Add Transaction
form.addEventListener('submit', function (e) {
    e.preventDefault();

    var description = document.getElementById('description').value;
    var amount = Number(document.getElementById('amount').value);
    var type = document.getElementById('type').value;
    var date = document.getElementById('date').value;

    if (description.trim() === '' || amount === 0) return;

    var transaction = {
        id: generateID(),
        description: description,
        amount: amount,
        type: type,
        date: date
    };

    transactions.push(transaction);
    localStorage.setItem('transactions_' + currentProfile, JSON.stringify(transactions));

    // Switch view to that transaction's month for better UX.
    var transDate = new Date(date + 'T00:00:00');
    currentDate = transDate;

    updateUI();
    form.reset();

    var today = new Date();
    var dd = String(today.getDate()).padStart(2, '0');
    var mm = String(today.getMonth() + 1).padStart(2, '0');
    var yyyy = today.getFullYear();
    document.getElementById('date').value = yyyy + '-' + mm + '-' + dd;
});

// Remove Transaction
window.removeTransaction = function (id) {
    transactions = transactions.filter(function (t) { return t.id !== id; });
    localStorage.setItem('transactions_' + currentProfile, JSON.stringify(transactions));
    updateUI();
};

function generateID() {
    return Math.floor(Math.random() * 100000000);
}

// Month Navigation
prevMonthBtn.addEventListener('click', function () {
    currentDate.setMonth(currentDate.getMonth() - 1);
    updateUI();
});

nextMonthBtn.addEventListener('click', function () {
    currentDate.setMonth(currentDate.getMonth() + 1);
    updateUI();
});

// Theme Toggle
themeBtn.addEventListener('click', function () {
    var current = document.body.getAttribute('data-theme');
    if (current === 'dark') {
        document.body.removeAttribute('data-theme');
        themeBtn.textContent = '🌙';
    } else {
        document.body.setAttribute('data-theme', 'dark');
        themeBtn.textContent = '☀️';
    }
});

// Backup Functionality
backupBtn.addEventListener('click', function () {
    var fullBackup = {
        version: '2.0',
        profiles: profiles,
        data: {}
    };

    // Collect data for each profile
    for (var i = 0; i < profiles.length; i++) {
        var pName = profiles[i];
        var pData = localStorage.getItem('transactions_' + pName);
        if (pData) {
            fullBackup.data[pName] = JSON.parse(pData);
        }
    }

    var dataStr = JSON.stringify(fullBackup, null, 2);
    var dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);

    var exportFileDefaultName = 'financeiro_FULL_backup_' + new Date().toISOString().slice(0, 10) + '.json';

    var linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
});

// Restore Functionality
restoreBtn.addEventListener('click', function () {
    restoreInput.click();
});

restoreInput.addEventListener('change', function (e) {
    var file = e.target.files[0];
    if (!file) return;

    var reader = new FileReader();
    reader.onload = function (event) {
        try {
            var importedData = JSON.parse(event.target.result);

            // Case 1: Full Backup (Version 2.0)
            if (importedData.version === '2.0' && importedData.profiles && importedData.data) {
                if (confirm('Deseja restaurar este backup COMPLETO? Isso substituirá TODOS os perfis e dados atuais.')) {
                    profiles = importedData.profiles;
                    localStorage.setItem('finance_profiles_list', JSON.stringify(profiles));

                    // Clear current transaction keys safely
                    var keysToDelete = [];
                    for (var key in localStorage) {
                        if (key.indexOf('transactions_') === 0) {
                            keysToDelete.push(key);
                        }
                    }
                    for (var j = 0; j < keysToDelete.length; j++) {
                        localStorage.removeItem(keysToDelete[j]);
                    }

                    // Restore each profile's data
                    for (var pName in importedData.data) {
                        localStorage.setItem('transactions_' + pName, JSON.stringify(importedData.data[pName]));
                    }

                    // Set to first profile in list or Padrao
                    currentProfile = profiles[0] || 'Padrao';
                    localStorage.setItem('finance_current_profile', currentProfile);
                    transactions = JSON.parse(localStorage.getItem('transactions_' + currentProfile)) || [];

                    updateProfileList();
                    updateUI();
                    alert('Backup completo restaurado com sucesso!');
                }
            }
            // Case 2: Legacy Single Profile Backup (Array of transactions)
            else if (Array.isArray(importedData)) {
                if (confirm('Este é um backup de perfil único. Deseja restaurá-lo no perfil ATUAL (' + currentProfile + ')?')) {
                    transactions = importedData;
                    localStorage.setItem('transactions_' + currentProfile, JSON.stringify(transactions));
                    updateUI();
                    alert('Perfil atual restaurado com sucesso!');
                }
            } else {
                alert('O arquivo de backup selecionado é inválido.');
            }
        } catch (err) {
            console.error(err);
            alert('Erro ao processar o arquivo de backup.');
        }
        // Reset input
        restoreInput.value = '';
    };
    reader.readAsText(file);
});

// PDF Export Functionality
pdfBtn.addEventListener('click', function () {
    var filtered = getFilteredTransactions();
    if (filtered.length === 0) {
        alert('Não há transações para exportar neste mês.');
        return;
    }

    var doc = new jspdf.jsPDF();
    var currentMonth = currentMonthDisplay.textContent;

    // Title
    doc.setFontSize(18);
    doc.text('Controle Financeiro - ' + currentMonth, 14, 22);

    // Summary
    doc.setFontSize(12);
    doc.text('Resumo do Mês:', 14, 32);

    var incomeValue = incomeEl.innerText;
    var expenseValue = expenseEl.innerText;
    var totalValue = balanceEl.innerText;

    doc.text('Entradas: ' + incomeValue, 14, 40);
    doc.text('Saídas: ' + expenseValue, 14, 48);
    doc.text('Saldo: ' + totalValue, 14, 56);

    // Table
    var tableData = filtered.map(function (t) {
        return [
            t.description,
            (t.type === 'income' ? '+' : '-') + ' ' + formatCurrency(t.amount),
            formatDate(t.date),
            (t.type === 'income' ? 'Entrada' : 'Saída')
        ];
    });

    doc.autoTable({
        startY: 65,
        head: [['Descrição', 'Valor', 'Data', 'Tipo']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillStyle: '#6366f1' }
    });

    doc.save('financeiro_' + currentMonth.replace(' ', '_') + '.pdf');
});

// Chart.js
function initChart() {
    var ctx = document.getElementById('financeChart').getContext('2d');

    chartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Entradas', 'Saídas'],
            datasets: [{
                data: [0, 0],
                backgroundColor: ['#10b981', '#ef4444'],
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        color: getComputedStyle(document.body).getPropertyValue('--text-color') || '#1a1a1a'
                    }
                }
            }
        }
    });
}

function updateChart(filteredTransactions) {
    if (!chartInstance) return;

    var income = filteredTransactions
        .filter(function (t) { return t.type === 'income'; })
        .reduce(function (acc, t) { return acc + t.amount; }, 0);

    var expense = filteredTransactions
        .filter(function (t) { return t.type === 'expense'; })
        .reduce(function (acc, t) { return acc + t.amount; }, 0);

    chartInstance.data.datasets[0].data = [income, expense];
    chartInstance.update();
}

// Tab Navigation
function initTabNavigation() {
    tabButtons.forEach(function (btn) {
        btn.addEventListener('click', function () {
            var targetTab = btn.getAttribute('data-tab');

            // Remove active class from all buttons and contents
            tabButtons.forEach(function (b) { b.classList.remove('active'); });
            tabContents.forEach(function (c) { c.classList.remove('active'); });

            // Add active class to clicked button and corresponding content
            btn.classList.add('active');
            document.getElementById(targetTab + '-tab').classList.add('active');

            // If switching to reports tab, update the report
            if (targetTab === 'relatorio') {
                updateComparisonReport();
            }
        });
    });
}

// Reports Functionality
function getMonthlyData(numMonths) {
    var monthlyData = [];
    var today = new Date();

    for (var i = numMonths - 1; i >= 0; i--) {
        var targetDate = new Date(today.getFullYear(), today.getMonth() - i, 1);
        var month = targetDate.getMonth();
        var year = targetDate.getFullYear();

        var monthTransactions = transactions.filter(function (t) {
            var tDate = new Date(t.date + 'T00:00:00');
            return tDate.getMonth() === month && tDate.getFullYear() === year;
        });

        var income = monthTransactions
            .filter(function (t) { return t.type === 'income'; })
            .reduce(function (acc, t) { return acc + t.amount; }, 0);

        var expense = monthTransactions
            .filter(function (t) { return t.type === 'expense'; })
            .reduce(function (acc, t) { return acc + t.amount; }, 0);

        var balance = income - expense;

        monthlyData.push({
            date: targetDate,
            month: targetDate.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }),
            income: income,
            expense: expense,
            balance: balance
        });
    }

    return monthlyData;
}

function updateComparisonReport() {
    var numMonths = parseInt(reportMonthsSelect.value);
    var monthlyData = getMonthlyData(numMonths);

    // Clear table body
    comparisonBody.innerHTML = '';

    // Populate table
    var totalIncome = 0;
    var totalExpense = 0;
    var totalBalance = 0;

    monthlyData.forEach(function (data, index) {
        var row = document.createElement('tr');

        // Calculate variation from previous month
        var variation = '';
        var variationClass = 'variation-neutral';
        if (index > 0) {
            var prevBalance = monthlyData[index - 1].balance;
            var diff = data.balance - prevBalance;
            if (diff > 0) {
                variation = '+' + formatCurrency(diff);
                variationClass = 'variation-positive';
            } else if (diff < 0) {
                variation = formatCurrency(diff);
                variationClass = 'variation-negative';
            } else {
                variation = formatCurrency(0);
            }
        } else {
            variation = '-';
        }

        // Capitalize first letter of month
        var monthName = data.month.charAt(0).toUpperCase() + data.month.slice(1);

        row.innerHTML =
            '<td data-label="Mês">' + monthName + '</td>' +
            '<td data-label="Entradas" class="type-income">' + formatCurrency(data.income) + '</td>' +
            '<td data-label="Saídas" class="type-expense">' + formatCurrency(data.expense) + '</td>' +
            '<td data-label="Saldo">' + formatCurrency(data.balance) + '</td>' +
            '<td data-label="Variação" class="' + variationClass + '">' + variation + '</td>';

        comparisonBody.appendChild(row);

        totalIncome += data.income;
        totalExpense += data.expense;
        totalBalance += data.balance;
    });

    // Add footer with totals
    comparisonFooter.innerHTML =
        '<tr>' +
        '<td>TOTAL</td>' +
        '<td class="type-income">' + formatCurrency(totalIncome) + '</td>' +
        '<td class="type-expense">' + formatCurrency(totalExpense) + '</td>' +
        '<td>' + formatCurrency(totalBalance) + '</td>' +
        '<td>-</td>' +
        '</tr>';

    // Update chart
    updateComparisonChart(monthlyData);
}

// Comparison Chart
function initComparisonChart() {
    var ctx = document.getElementById('comparisonChart').getContext('2d');

    comparisonChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: [],
            datasets: [
                {
                    label: 'Entradas',
                    data: [],
                    backgroundColor: '#10b981',
                    borderRadius: 6
                },
                {
                    label: 'Saídas',
                    data: [],
                    backgroundColor: '#ef4444',
                    borderRadius: 6
                },
                {
                    label: 'Saldo',
                    data: [],
                    backgroundColor: '#6366f1',
                    borderRadius: 6
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        color: getComputedStyle(document.body).getPropertyValue('--text-color') || '#1a1a1a'
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function (value) {
                            return 'R$ ' + value.toLocaleString('pt-BR');
                        }
                    }
                }
            }
        }
    });
}

function updateComparisonChart(monthlyData) {
    if (!comparisonChartInstance) return;

    var labels = monthlyData.map(function (d) {
        var parts = d.month.split(' ');
        var month = parts[0].substring(0, 3); // First 3 letters
        var year = parts[1].substring(2); // Last 2 digits of year
        return month.charAt(0).toUpperCase() + month.slice(1) + '/' + year;
    });

    var incomeData = monthlyData.map(function (d) { return d.income; });
    var expenseData = monthlyData.map(function (d) { return d.expense; });
    var balanceData = monthlyData.map(function (d) { return d.balance; });

    comparisonChartInstance.data.labels = labels;
    comparisonChartInstance.data.datasets[0].data = incomeData;
    comparisonChartInstance.data.datasets[1].data = expenseData;
    comparisonChartInstance.data.datasets[2].data = balanceData;
    comparisonChartInstance.update();
}

// Report month selector change event
reportMonthsSelect.addEventListener('change', function () {
    updateComparisonReport();
});

// Export Report PDF
exportReportPdfBtn.addEventListener('click', function () {
    exportReportToPDF();
});

function exportReportToPDF() {
    var numMonths = parseInt(reportMonthsSelect.value);
    var monthlyData = getMonthlyData(numMonths);

    if (monthlyData.length === 0) {
        alert('Não há dados para exportar.');
        return;
    }

    var doc = new jspdf.jsPDF();

    // Title
    doc.setFontSize(16);
    doc.text('Relatório de Comparação Mensal', 14, 20);

    // Subtitle with period
    doc.setFontSize(10);
    var periodText = 'Período: Últimos ' + numMonths + ' meses';
    doc.text(periodText, 14, 28);
    doc.text('Perfil: ' + currentProfile, 14, 34);

    // Prepare table data
    var tableData = [];
    var totalIncome = 0;
    var totalExpense = 0;
    var totalBalance = 0;

    monthlyData.forEach(function (data, index) {
        var variation = '';
        if (index > 0) {
            var prevBalance = monthlyData[index - 1].balance;
            var diff = data.balance - prevBalance;
            if (diff > 0) {
                variation = '+' + formatCurrency(diff);
            } else if (diff < 0) {
                variation = formatCurrency(diff);
            } else {
                variation = formatCurrency(0);
            }
        } else {
            variation = '-';
        }

        var monthName = data.month.charAt(0).toUpperCase() + data.month.slice(1);

        tableData.push([
            monthName,
            formatCurrency(data.income),
            formatCurrency(data.expense),
            formatCurrency(data.balance),
            variation
        ]);

        totalIncome += data.income;
        totalExpense += data.expense;
        totalBalance += data.balance;
    });

    // Add totals row
    tableData.push([
        'TOTAL',
        formatCurrency(totalIncome),
        formatCurrency(totalExpense),
        formatCurrency(totalBalance),
        '-'
    ]);

    // Create table
    doc.autoTable({
        startY: 40,
        head: [['Mês', 'Entradas', 'Saídas', 'Saldo', 'Variação']],
        body: tableData,
        theme: 'grid',
        headStyles: {
            fillColor: [99, 102, 241],
            fontSize: 9
        },
        bodyStyles: {
            fontSize: 8
        },
        footStyles: {
            fillColor: [240, 242, 245],
            textColor: [26, 26, 26],
            fontStyle: 'bold'
        },
        didParseCell: function (data) {
            // Make the last row (totals) bold
            if (data.row.index === tableData.length - 1) {
                data.cell.styles.fontStyle = 'bold';
                data.cell.styles.fillColor = [240, 242, 245];
            }
        }
    });

    // Add chart image
    var finalY = doc.lastAutoTable.finalY || 40;

    // Capture chart as image
    var chartCanvas = document.getElementById('comparisonChart');
    var chartImage = chartCanvas.toDataURL('image/png');

    // Add chart to PDF
    doc.setFontSize(11);
    doc.text('Gráfico de Comparação', 14, finalY + 10);

    // Calculate available space
    var pageHeight = doc.internal.pageSize.height;
    var availableHeight = pageHeight - finalY - 20;
    var chartHeight = Math.min(80, availableHeight);

    if (chartHeight > 30) {
        doc.addImage(chartImage, 'PNG', 14, finalY + 15, 180, chartHeight);
    }

    // Save PDF
    var fileName = 'relatorio_comparacao_' + numMonths + 'meses_' + new Date().toISOString().slice(0, 10) + '.pdf';
    doc.save(fileName);
}

init();

