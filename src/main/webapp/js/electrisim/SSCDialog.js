import { devLog } from './utils/devLog.js?v=ed0c28fbe4';
import { Dialog } from './Dialog.js?v=76828dd4fd';
import { createEconomicTabContent, buildCostPerUnitByCurrency } from './utils/economicTabHelper.js?v=f94554c6e5';

// Default values for SSC (STATCOM) parameters (based on pandapower documentation)
export const defaultSSCData = {
    name: "SSC(STATCOM)",
    r_ohm: 0.0,
    x_ohm: 1.0,
    set_vm_pu: 1.0,
    vm_internal_pu: 1.0,
    va_internal_degree: 0.0,
    controllable: true,
    in_service: true,
    cost_per_unit_by_currency: "0",
    dyn_statcom_enabled: true,
    dyn_statcom_voltage_control: true,
    dyn_statcom_kqv: 2.0,
    dyn_statcom_deadband_percent: 10.0,
    dyn_statcom_imax_pu: 1.0,
    dyn_statcom_kvp: 20.0,
    dyn_statcom_kvi: 100.0
};

export class SSCDialog extends Dialog {
    constructor(editorUi) {
        super('SSC (STATCOM) Parameters', 'Apply');
        
        this.ui = editorUi || window.App?.main?.editor?.editorUi;
        this.graph = this.ui?.editor?.graph;
        this.currentTab = 'electrical';
        this.data = { ...defaultSSCData };
        this.inputs = new Map(); // Initialize inputs map for form elements
        
        // Electrical parameters (necessary for executing a power flow calculation)
        this.electricalParameters = [
            {
                id: 'name',
                label: 'SSC Name',
                description: 'Name identifier for the SSC (STATCOM)',
                type: 'text',
                value: this.data.name
            }
        ];

        // Coupling transformer parameters
        this.couplingParameters = [
            {
                id: 'r_ohm',
                label: 'Resistance (Ω)',
                description: 'Resistance of the coupling transformer of the STATCOM. Not used by the load flow, which solves the STATCOM as a voltage-controlled source; kept for the exported pandapower SSC element.',
                type: 'number',
                value: this.data.r_ohm.toString(),
                step: '0.01',
                min: '0'
            },
            {
                id: 'x_ohm',
                label: 'Reactance (Ω)',
                description: 'Reactance of the coupling transformer of the STATCOM. Not used by the load flow, which solves the STATCOM as a voltage-controlled source; kept for the exported pandapower SSC element.',
                type: 'number',
                value: this.data.x_ohm.toString(),
                step: '0.01'
            }
        ];

        // Control parameters
        this.controlParameters = [
            {
                id: 'set_vm_pu',
                label: 'Voltage Set Point (p.u.)',
                description: 'Bus voltage the STATCOM holds. The load flow chooses the STATCOM\'s reactive power, within its Q rating, to hold this voltage. If the rating is not enough, Q stops at the rating and the voltage ends away from this value.',
                type: 'number',
                value: this.data.set_vm_pu.toString(),
                step: '0.01',
                min: '0'
            },
            {
                id: 'vm_internal_pu',
                label: 'Internal Voltage (p.u.)',
                description: 'Voltage magnitude of the STATCOM converter. Not used by the load flow; kept for the exported pandapower SSC element.',
                type: 'number',
                value: this.data.vm_internal_pu.toString(),
                step: '0.01',
                min: '0'
            },
            {
                id: 'va_internal_degree',
                label: 'Internal Angle (degrees)',
                description: 'Voltage angle of the STATCOM converter. Not used by the load flow; kept for the exported pandapower SSC element.',
                type: 'number',
                value: this.data.va_internal_degree.toString(),
                step: '0.1'
            },
            {
                id: 'q_max_mvar',
                label: 'Q rating, capacitive (Mvar)',
                description: 'Largest reactive power the STATCOM can supply (positive, e.g. 50). The load flow keeps the STATCOM\'s Q at or below this; 0 = it cannot supply Q. Leave both ratings empty for no limit. Grid Code P–Q with "Park Controller — exactly as configured" pushes the STATCOM to this value for the capacitive edge of the envelope; a STATCOM without ratings is left out of that sweep.',
                type: 'number',
                value: '',
                placeholder: 'no limit',
                step: '0.1',
                min: '0'
            },
            {
                id: 'q_min_mvar',
                label: 'Q rating, inductive (Mvar)',
                description: 'Largest reactive power the STATCOM can absorb, entered as a negative number (e.g. -50). The load flow keeps the STATCOM\'s Q at or above this; 0 = it cannot absorb Q. Grid Code P–Q uses it for the inductive edge of the envelope.',
                type: 'number',
                value: '',
                placeholder: 'no limit',
                step: '0.1',
                max: '0'
            }
        ];
        
        // Configuration parameters
        this.configParameters = [
            {
                id: 'controllable',
                label: 'Controllable',
                description: 'Ticked: the STATCOM regulates its bus voltage, with Q within its rating. Unticked: it does not regulate and exchanges no reactive power (Grid Code P–Q does not sweep it either).',
                type: 'checkbox',
                value: this.data.controllable
            },
            {
                id: 'in_service',
                label: 'In Service',
                description: 'Specifies if the SSC is in service (True/False)',
                type: 'checkbox',
                value: this.data.in_service
            }
        ];

        // Time-domain model (Transient Stability, ANDES): a converter with no active power
        this.dynamicsParameters = [
            {
                id: 'dyn_statcom_enabled',
                label: 'Model in Transient Stability (ANDES)',
                description: 'Ticked: the STATCOM is a converter (REGCA1 + REECA1, no active power) in the time-domain simulation. Its rating is the larger of the Q ratings.',
                type: 'checkbox',
                value: this.data.dyn_statcom_enabled
            },
            {
                id: 'dyn_statcom_voltage_control',
                label: 'Regulate the bus voltage',
                description: 'Ticked: a PI controller holds the voltage of the load flow. Unticked: the STATCOM holds its load-flow reactive power. In both cases the k-factor injection below acts in a dip.',
                type: 'checkbox',
                value: this.data.dyn_statcom_voltage_control
            },
            {
                id: 'dyn_statcom_kqv',
                label: 'k-factor in a voltage dip',
                description: 'Additional reactive current per unit of voltage drop beyond the deadband (p.u. current / p.u. voltage, on the STATCOM rating). Grid codes ask for 2 to 6.',
                type: 'number',
                value: String(this.data.dyn_statcom_kqv),
                step: '0.5',
                min: '0',
                max: '10'
            },
            {
                id: 'dyn_statcom_deadband_percent',
                label: 'Voltage deadband (± %)',
                description: 'No additional reactive current while the voltage stays within this band around its value before the disturbance.',
                type: 'number',
                value: String(this.data.dyn_statcom_deadband_percent),
                step: '1',
                min: '0',
                max: '50'
            },
            {
                id: 'dyn_statcom_imax_pu',
                label: 'Current limit (p.u.)',
                description: 'Largest current of the converter during a disturbance, on its rating. Use the short-time capability of the supplier (e.g. 1.0 to 1.5).',
                type: 'number',
                value: String(this.data.dyn_statcom_imax_pu),
                step: '0.05',
                min: '0.1'
            },
            {
                id: 'dyn_statcom_kvp',
                label: 'Voltage control, proportional gain',
                description: 'Reactive current per p.u. of voltage error, on the STATCOM rating. Used when the STATCOM regulates the bus voltage.',
                type: 'number',
                value: String(this.data.dyn_statcom_kvp),
                step: '1',
                min: '0'
            },
            {
                id: 'dyn_statcom_kvi',
                label: 'Voltage control, integral gain (1/s)',
                description: 'Integral gain of the voltage controller, on the STATCOM rating.',
                type: 'number',
                value: String(this.data.dyn_statcom_kvi),
                step: '5',
                min: '0'
            }
        ];

        // Economic parameters (for Economic Analysis)
        this.economicParameters = [
            { id: 'cost_per_unit_by_currency', label: 'Cost per unit', description: 'Cost per unit for Economic Analysis CAPEX calculation', type: 'text', value: '' }
        ];
    }
    
    getDescription() {
        return '<strong>Configure SSC (STATCOM) Parameters</strong><br>Set parameters for Static Synchronous Compensator with voltage control capabilities. See the <a href="https://electrisim.com/documentation.html#ssc" target="_blank" rel="noopener noreferrer">Electrisim documentation</a>.';
    }
    
    show(callback) {
        // Store callback for later use
        this.callback = callback;
        
        // Create custom dialog content with tabs
        this.showTabDialog();
    }
    
    showTabDialog() {
        // Use global App if ui is not valid
        this.ui = this.ui || window.App?.main?.editor?.editorUi;
        
        // Create main container
        const container = document.createElement('div');
        Object.assign(container.style, {
            fontFamily: 'Arial, sans-serif',
            fontSize: '14px',
            lineHeight: '1.5',
            color: '#333',
            padding: '0',
            margin: '0',
            width: '100%',
            height: '100%',
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column'
        });

        // Add description
        const description = document.createElement('div');
        Object.assign(description.style, {
            padding: '6px 10px',
            backgroundColor: '#e3f2fd',
            border: '1px solid #bbdefb',
            borderRadius: '4px',
            fontSize: '12px',
            color: '#1565c0',
            marginBottom: '12px'
        });
        description.innerHTML = this.getDescription();
        container.appendChild(description);

        // Create tab container
        const tabContainer = document.createElement('div');
        Object.assign(tabContainer.style, {
            display: 'flex',
            borderBottom: '2px solid #e9ecef',
            marginBottom: '16px'
        });

        // Create tabs
        const electricalTab = this.createTab('Electrical', 'electrical', this.currentTab === 'electrical');
        const couplingTab = this.createTab('Coupling Transformer', 'coupling', this.currentTab === 'coupling');
        const dynamicsTab = this.createTab('Dynamics (ANDES)', 'dynamics', this.currentTab === 'dynamics');
        const economicTab = this.createTab('Economic', 'economic', this.currentTab === 'economic');

        tabContainer.appendChild(electricalTab);
        tabContainer.appendChild(couplingTab);
        tabContainer.appendChild(dynamicsTab);
        tabContainer.appendChild(economicTab);
        container.appendChild(tabContainer);

        // Create content area
        const contentArea = document.createElement('div');
        Object.assign(contentArea.style, {
            overflowY: 'auto',
            overflowX: 'hidden',
            flex: '1 1 auto',
            minHeight: '0',
            scrollbarWidth: 'thin',
            scrollbarColor: '#c1c1c1 #f1f1f1',
            paddingRight: '8px'
        });

        // Create tab content containers
        const electricalContent = this.createTabContent('electrical', [...this.electricalParameters, ...this.controlParameters, ...this.configParameters]);
        const couplingContent = this.createTabContent('coupling', this.couplingParameters);
        const dynamicsContent = this.createTabContent('dynamics', this.dynamicsParameters);
        const economicContent = this.createTabContent('economic', this.economicParameters);

        contentArea.appendChild(electricalContent);
        contentArea.appendChild(couplingContent);
        contentArea.appendChild(dynamicsContent);
        contentArea.appendChild(economicContent);
        container.appendChild(contentArea);

        // Add button container
        const buttonContainer = document.createElement('div');
        Object.assign(buttonContainer.style, {
            display: 'flex',
            gap: '8px',
            justifyContent: 'flex-end',
            marginTop: '16px',
            paddingTop: '16px',
            borderTop: '1px solid #e9ecef'
        });

        const cancelButton = this.createButton('Cancel', '#6c757d', '#5a6268');
        const applyButton = this.createButton('Apply', '#007bff', '#0056b3');
        
        cancelButton.onclick = (e) => {
            e.preventDefault();
            this.closeDialog();
        };

        applyButton.onclick = (e) => {
            e.preventDefault();
            const values = this.getFormValues();
            devLog('SSC values:', values);
            
            if (this.callback) {
                this.callback(values);
            }
            
            this.closeDialog();
        };

        buttonContainer.appendChild(cancelButton);
        buttonContainer.appendChild(applyButton);
        container.appendChild(buttonContainer);

        this.container = container;
        
        // Tab click handlers
        electricalTab.onclick = () => this.switchTab('electrical', electricalTab, [couplingTab, dynamicsTab, economicTab], electricalContent, [couplingContent, dynamicsContent, economicContent]);
        couplingTab.onclick = () => this.switchTab('coupling', couplingTab, [electricalTab, dynamicsTab, economicTab], couplingContent, [electricalContent, dynamicsContent, economicContent]);
        dynamicsTab.onclick = () => this.switchTab('dynamics', dynamicsTab, [electricalTab, couplingTab, economicTab], dynamicsContent, [electricalContent, couplingContent, economicContent]);
        economicTab.onclick = () => this.switchTab('economic', economicTab, [electricalTab, couplingTab, dynamicsTab], economicContent, [electricalContent, couplingContent, dynamicsContent]);

        // Show dialog using DrawIO's dialog system
        if (this.ui && typeof this.ui.showDialog === 'function') {
            const screenHeight = window.innerHeight - 80;
            this.ui.showDialog(container, 1000, screenHeight, true, false);
        } else {
            this.showModalFallback(container);
        }
    }
    
    createTab(title, tabId, isActive) {
        const tab = document.createElement('div');
        Object.assign(tab.style, {
            padding: '12px 20px',
            cursor: 'pointer',
            borderBottom: isActive ? '2px solid #007bff' : '2px solid transparent',
            backgroundColor: isActive ? '#f8f9fa' : 'transparent',
            color: isActive ? '#007bff' : '#6c757d',
            fontWeight: isActive ? '600' : '400',
            transition: 'all 0.2s ease',
            userSelect: 'none'
        });
        tab.textContent = title;
        tab.dataset.tab = tabId;
        
        tab.addEventListener('mouseenter', () => {
            if (!tab.classList.contains('active')) {
                tab.style.backgroundColor = '#f8f9fa';
            }
        });
        
        tab.addEventListener('mouseleave', () => {
            if (!tab.classList.contains('active')) {
                tab.style.backgroundColor = 'transparent';
            }
        });
        
        if (isActive) {
            tab.classList.add('active');
        }
        
        return tab;
    }
    
    createTabContent(tabId, parameters) {
        if (tabId === 'economic' && parameters && parameters.length > 0 && parameters[0]?.id === 'cost_per_unit_by_currency') {
            const content = document.createElement('div');
            content.dataset.tab = tabId;
            content.style.display = tabId === this.currentTab ? 'block' : 'none';
            content.appendChild(createEconomicTabContent(buildCostPerUnitByCurrency(this.data), this.inputs, true));
            return content;
        }

        const content = document.createElement('div');
        content.dataset.tab = tabId;
        Object.assign(content.style, {
            display: tabId === this.currentTab ? 'block' : 'none'
        });

        const form = document.createElement('form');
        Object.assign(form.style, {
            display: 'flex',
            flexDirection: 'column',
            gap: '16px'
        });

        parameters.forEach(param => {
            const isNameField = param.id === 'name';
            const parameterRow = document.createElement('div');
            Object.assign(parameterRow.style, {
                display: 'grid',
                gridTemplateColumns: isNameField ? 'minmax(0, 1fr) minmax(300px, 1.2fr)' : '1fr 200px',
                gap: '20px',
                alignItems: 'start',
                padding: '16px',
                backgroundColor: '#f8f9fa',
                border: '1px solid #e9ecef',
                borderRadius: '8px',
                minHeight: '80px'
            });

            // Left column: Label and description
            const leftColumn = document.createElement('div');
            Object.assign(leftColumn.style, {
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                minHeight: '60px'
            });

            const label = document.createElement('label');
            Object.assign(label.style, {
                fontWeight: '600',
                fontSize: '14px',
                color: '#495057',
                marginBottom: '6px',
                lineHeight: '1.2'
            });
            label.textContent = param.label;
            label.htmlFor = param.id;

            const description = document.createElement('div');
            Object.assign(description.style, {
                fontSize: '12px',
                color: '#6c757d',
                lineHeight: '1.4',
                fontStyle: 'italic',
                marginBottom: '4px'
            });
            description.textContent = param.description;

            leftColumn.appendChild(label);
            leftColumn.appendChild(description);

            // Right column: Input field with fixed width
            const rightColumn = document.createElement('div');
            Object.assign(rightColumn.style, {
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                minHeight: '60px',
                width: isNameField ? '100%' : '200px',
                ...(isNameField ? { minWidth: '0' } : {})
            });
            
            let input;
            
            // Handle different input types
            if (param.type === 'checkbox') {
                input = document.createElement('input');
                input.type = 'checkbox';
                input.checked = param.value;
                Object.assign(input.style, {
                    width: '24px',
                    height: '24px',
                    accentColor: '#007bff',
                    cursor: 'pointer',
                    margin: '0'
                });
            } else {
                input = document.createElement('input');
                input.type = param.type;
                input.value = param.value;
                if (param.placeholder) input.placeholder = param.placeholder;
                Object.assign(input.style, {
                    width: isNameField ? '100%' : '180px',
                    ...(isNameField ? { minWidth: '0' } : {}),
                    padding: '10px 14px',
                    border: '2px solid #ced4da',
                    borderRadius: '6px',
                    fontSize: '14px',
                    fontFamily: 'inherit',
                    backgroundColor: '#ffffff',
                    boxSizing: 'border-box',
                    transition: 'all 0.2s ease',
                    outline: 'none'
                });
                
                input.addEventListener('focus', () => {
                    input.style.borderColor = '#007bff';
                    input.style.boxShadow = '0 0 0 3px rgba(0, 123, 255, 0.15)';
                    input.style.transform = 'translateY(-1px)';
                });
                
                input.addEventListener('blur', () => {
                    input.style.borderColor = '#ced4da';
                    input.style.boxShadow = 'none';
                    input.style.transform = 'translateY(0)';
                });
                
                // Add hover effect
                input.addEventListener('mouseenter', () => {
                    if (input !== document.activeElement) {
                        input.style.borderColor = '#adb5bd';
                        input.style.backgroundColor = '#f8f9fa';
                    }
                });
                
                input.addEventListener('mouseleave', () => {
                    if (input !== document.activeElement) {
                        input.style.borderColor = '#ced4da';
                        input.style.backgroundColor = '#ffffff';
                    }
                });
            }
            
            // Set additional attributes for number inputs
            if (param.type === 'number') {
                if (param.step) input.step = param.step;
                if (param.min !== undefined) input.min = param.min;
                if (param.max !== undefined) input.max = param.max;
            }

            input.id = param.id;
            this.inputs.set(param.id, input);
            rightColumn.appendChild(input);

            parameterRow.appendChild(leftColumn);
            parameterRow.appendChild(rightColumn);
            form.appendChild(parameterRow);
        });

        content.appendChild(form);
        return content;
    }
    
    createButton(text, bgColor, hoverColor) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = text;
        Object.assign(button.style, {
            padding: '8px 16px',
            backgroundColor: bgColor,
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '14px',
            fontWeight: '500',
            transition: 'background-color 0.2s'
        });
        
        button.addEventListener('mouseenter', () => {
            button.style.backgroundColor = hoverColor;
        });
        
        button.addEventListener('mouseleave', () => {
            button.style.backgroundColor = bgColor;
        });
        
        return button;
    }
    
    switchTab(tabId, activeTab, inactiveTabs, activeContent, inactiveContents) {
        this.currentTab = tabId;
        
        // Update active tab styles
        Object.assign(activeTab.style, {
            borderBottom: '2px solid #007bff',
            backgroundColor: '#f8f9fa',
            color: '#007bff',
            fontWeight: '600'
        });
        activeTab.classList.add('active');
        
        // Update inactive tab styles
        inactiveTabs.forEach(inactiveTab => {
            Object.assign(inactiveTab.style, {
                borderBottom: '2px solid transparent',
                backgroundColor: 'transparent',
                color: '#6c757d',
                fontWeight: '400'
            });
            inactiveTab.classList.remove('active');
        });
        
        // Update content visibility
        activeContent.style.display = 'block';
        inactiveContents.forEach(inactiveContent => {
            inactiveContent.style.display = 'none';
        });
    }
    
    getFormValues() {
        const values = {};
        
        // Collect all parameter values from all tabs
        [...this.electricalParameters, ...this.couplingParameters, ...this.controlParameters, ...this.configParameters, ...(this.dynamicsParameters || []), ...(this.economicParameters || [])].forEach(param => {
            const input = this.inputs.get(param.id);
            if (input) {
                if (param.id === 'cost_per_unit_by_currency') {
                    values[param.id] = input.value || '0';
                } else if (param.type === 'number' && param.placeholder && String(input.value).trim() === '') {
                    // Q ratings: empty means "no limit", which differs from 0 ("no capability").
                    values[param.id] = '';
                } else if (param.type === 'number') {
                    values[param.id] = parseFloat(input.value) || 0;
                } else if (param.type === 'checkbox') {
                    values[param.id] = input.checked;
                } else {
                    values[param.id] = input.value;
                }
            }
        });
        
        return values;
    }
    
    destroy() {
        // Call parent destroy method
        super.destroy();
        
        // Clear global dialog flags to allow future dialogs
        if (window._globalDialogShowing) {
            delete window._globalDialogShowing;
        }
        
        devLog('SSC dialog destroyed and flags cleared');
    }
    
    populateDialog(cellData) {
        devLog('=== SSCDialog.populateDialog called ===');
        devLog('Cell data:', cellData);
        
        // Log initial parameter values
        devLog('Initial parameter values:');
        [...this.electricalParameters, ...this.controlParameters, ...this.configParameters].forEach(param => {
            devLog(`  ${param.id}: ${param.value} (${param.type})`);
        });
        
        // Update parameter values based on cell data
        if (cellData && cellData.attributes) {
            devLog(`Found ${cellData.attributes.length} attributes to process`);
            
            for (let i = 0; i < cellData.attributes.length; i++) {
                const attribute = cellData.attributes[i];
                const attributeName = attribute.name;
                const attributeValue = attribute.value;
                
                devLog(`Processing attribute: ${attributeName} = ${attributeValue}`);
                
                if (attributeName === 'cost_per_unit_by_currency') {
                    this.data[attributeName] = attributeValue;
                    const ep = this.economicParameters?.find(p => p.id === attributeName);
                    if (ep) ep.value = attributeValue.toString();
                }
                
                // Update the dialog's parameter values (not DOM inputs)
                const electricalParam = [...this.electricalParameters, ...this.couplingParameters].find(p => p.id === attributeName);
                if (electricalParam) {
                    const oldValue = electricalParam.value;
                    if (electricalParam.type === 'checkbox') {
                        electricalParam.value = attributeValue === 'true' || attributeValue === true;
                    } else {
                        electricalParam.value = attributeValue;
                    }
                    devLog(`  Updated electrical ${attributeName}: ${oldValue} → ${electricalParam.value}`);
                }
                
                const controlParam = this.controlParameters.find(p => p.id === attributeName);
                if (controlParam) {
                    const oldValue = controlParam.value;
                    if (controlParam.type === 'checkbox') {
                        controlParam.value = attributeValue === 'true' || attributeValue === true;
                    } else {
                        controlParam.value = attributeValue;
                    }
                    devLog(`  Updated control ${attributeName}: ${oldValue} → ${controlParam.value}`);
                }
                
                const configParam = this.configParameters.find(p => p.id === attributeName);
                if (configParam) {
                    const oldValue = configParam.value;
                    if (configParam.type === 'checkbox') {
                        configParam.value = attributeValue === 'true' || attributeValue === true;
                    } else {
                        configParam.value = attributeValue;
                    }
                    devLog(`  Updated config ${attributeName}: ${oldValue} → ${configParam.value}`);
                }
                
                const dynamicsParam = this.dynamicsParameters?.find(p => p.id === attributeName);
                if (dynamicsParam) {
                    if (dynamicsParam.type === 'checkbox') {
                        dynamicsParam.value = attributeValue === 'true' || attributeValue === true;
                    } else if (String(attributeValue).trim() !== '') {
                        dynamicsParam.value = attributeValue;
                    }
                }
                const economicParam = this.economicParameters?.find(p => p.id === attributeName);
                if (!electricalParam && !controlParam && !configParam && !dynamicsParam && !economicParam) {
                    devLog(`  WARNING: No parameter found for attribute ${attributeName}`);
                }
            }
        } else {
            devLog('No cell data or attributes found');
        }
        
        // Log final parameter values
        devLog('Final parameter values:');
        [...this.electricalParameters, ...this.controlParameters, ...this.configParameters].forEach(param => {
            devLog(`  ${param.id}: ${param.value} (${param.type})`);
        });
        
        devLog('=== SSCDialog.populateDialog completed ===');
    }
}

// Legacy exports for backward compatibility (maintaining AG-Grid structure for existing code)
export const rowDefsSSC = [defaultSSCData];

export const columnDefsSSC = [  
    {
        field: "name",
        headerTooltip: "Name of the SSC(STATCOM)",
        maxWidth: 150
    },
    {
        field: "r_ohm",
        headerTooltip: "Resistance of the coupling transformer component of SSC(STATCOM)",
        maxWidth: 120,
        valueParser: 'numberParser'
    },
    {
        field: "x_ohm",
        headerTooltip: "Reactance of the coupling transformer component of SSC(STATCOM)",
        maxWidth: 120,
        valueParser: 'numberParser'
    },
    {
        field: "set_vm_pu",
        headerTooltip: "Set-point for the bus voltage magnitude at the connection bus",
        maxWidth: 140,
        valueParser: 'numberParser'
    },
    {
        field: "vm_internal_pu",
        headerTooltip: "The voltage magnitude of the voltage source converter VSC at the SSC(STATCOM)",
        maxWidth: 160,
        valueParser: 'numberParser'
    },
    {
        field: "va_internal_degree",
        headerTooltip: "The voltage angle of the voltage source converter VSC at the SSC(STATCOM)",
        maxWidth: 180,
        valueParser: 'numberParser'
    },
    {
        field: "controllable",
        headerTooltip: "Whether the element is considered as actively controlling or as a fixed shunt impedance",
        maxWidth: 120
    },
    {
        field: "in_service",
        headerTooltip: "Specifies if the SSC is in service (True/False)",
        maxWidth: 100
    }
];
  
export const gridOptionsSSC = {
    columnDefs: columnDefsSSC,
    defaultColDef: {  
        minWidth: 100,
        editable: true,
    },
    rowData: rowDefsSSC,
    singleClickEdit: true,
    stopEditingWhenCellsLoseFocus: true
};     

// Make all necessary variables globally available
globalThis.gridOptionsSSC = gridOptionsSSC;
globalThis.rowDefsSSC = rowDefsSSC;
globalThis.columnDefsSSC = columnDefsSSC;
globalThis.SSCDialog = SSCDialog;
  
  
  
  