import type { DtcSeverity } from './definitions';

export interface DtcCatalogEntry {
  description: string;
  severity: DtcSeverity;
  category: string;
}

/**
 * Curated SAE J2012 diagnostic trouble code catalog covering the most frequent
 * powertrain, chassis, body, and network faults encountered in automotive service.
 */
export const DTC_CATALOG: Readonly<Record<string, DtcCatalogEntry>> = {
  // Fuel & Air Metering (P0100-P0299)
  P0100: { description: 'Mass or Volume Air Flow (MAF) Circuit Malfunction', severity: 'medium', category: 'Air/Fuel' },
  P0101: {
    description: 'Mass or Volume Air Flow (MAF) Circuit Range/Performance',
    severity: 'medium',
    category: 'Air/Fuel',
  },
  P0102: { description: 'Mass or Volume Air Flow (MAF) Circuit Low Input', severity: 'medium', category: 'Air/Fuel' },
  P0103: { description: 'Mass or Volume Air Flow (MAF) Circuit High Input', severity: 'medium', category: 'Air/Fuel' },
  P0104: {
    description: 'Mass or Volume Air Flow (MAF) Circuit Intermittent',
    severity: 'medium',
    category: 'Air/Fuel',
  },
  P0105: {
    description: 'Manifold Absolute Pressure (MAP) / Barometric Pressure Circuit Malfunction',
    severity: 'medium',
    category: 'Air/Fuel',
  },
  P0106: {
    description: 'MAP / Barometric Pressure Circuit Range/Performance',
    severity: 'medium',
    category: 'Air/Fuel',
  },
  P0107: { description: 'MAP / Barometric Pressure Circuit Low Input', severity: 'medium', category: 'Air/Fuel' },
  P0108: { description: 'MAP / Barometric Pressure Circuit High Input', severity: 'medium', category: 'Air/Fuel' },
  P0110: {
    description: 'Intake Air Temperature (IAT) Sensor 1 Circuit Malfunction',
    severity: 'low',
    category: 'Sensors',
  },
  P0111: {
    description: 'Intake Air Temperature (IAT) Sensor 1 Circuit Range/Performance',
    severity: 'low',
    category: 'Sensors',
  },
  P0112: {
    description: 'Intake Air Temperature (IAT) Sensor 1 Circuit Low Input',
    severity: 'low',
    category: 'Sensors',
  },
  P0113: {
    description: 'Intake Air Temperature (IAT) Sensor 1 Circuit High Input',
    severity: 'low',
    category: 'Sensors',
  },
  P0115: {
    description: 'Engine Coolant Temperature (ECT) Sensor 1 Circuit Malfunction',
    severity: 'medium',
    category: 'Cooling',
  },
  P0116: {
    description: 'Engine Coolant Temperature (ECT) Sensor 1 Range/Performance',
    severity: 'medium',
    category: 'Cooling',
  },
  P0117: {
    description: 'Engine Coolant Temperature (ECT) Sensor 1 Circuit Low Input',
    severity: 'high',
    category: 'Cooling',
  },
  P0118: {
    description: 'Engine Coolant Temperature (ECT) Sensor 1 Circuit High Input',
    severity: 'high',
    category: 'Cooling',
  },
  P0120: {
    description: 'Throttle/Pedal Position Sensor A Circuit Malfunction',
    severity: 'high',
    category: 'Throttle',
  },
  P0121: { description: 'Throttle/Pedal Position Sensor A Range/Performance', severity: 'high', category: 'Throttle' },
  P0122: { description: 'Throttle/Pedal Position Sensor A Circuit Low Input', severity: 'high', category: 'Throttle' },
  P0123: { description: 'Throttle/Pedal Position Sensor A Circuit High Input', severity: 'high', category: 'Throttle' },
  P0125: {
    description: 'Insufficient Coolant Temperature for Closed Loop Fuel Control',
    severity: 'medium',
    category: 'Cooling',
  },
  P0128: {
    description: 'Coolant Thermostat (Coolant Temp Below Thermostat Regulating Temp)',
    severity: 'medium',
    category: 'Cooling',
  },
  P0130: { description: 'O2 Sensor Circuit Malfunction (Bank 1, Sensor 1)', severity: 'medium', category: 'Emissions' },
  P0131: { description: 'O2 Sensor Circuit Low Voltage (Bank 1, Sensor 1)', severity: 'medium', category: 'Emissions' },
  P0132: {
    description: 'O2 Sensor Circuit High Voltage (Bank 1, Sensor 1)',
    severity: 'medium',
    category: 'Emissions',
  },
  P0133: {
    description: 'O2 Sensor Circuit Slow Response (Bank 1, Sensor 1)',
    severity: 'medium',
    category: 'Emissions',
  },
  P0134: {
    description: 'O2 Sensor Circuit No Activity Detected (Bank 1, Sensor 1)',
    severity: 'medium',
    category: 'Emissions',
  },
  P0135: {
    description: 'O2 Sensor Heater Circuit Malfunction (Bank 1, Sensor 1)',
    severity: 'low',
    category: 'Emissions',
  },
  P0136: { description: 'O2 Sensor Circuit Malfunction (Bank 1, Sensor 2)', severity: 'low', category: 'Emissions' },
  P0137: { description: 'O2 Sensor Circuit Low Voltage (Bank 1, Sensor 2)', severity: 'low', category: 'Emissions' },
  P0138: { description: 'O2 Sensor Circuit High Voltage (Bank 1, Sensor 2)', severity: 'low', category: 'Emissions' },
  P0139: { description: 'O2 Sensor Circuit Slow Response (Bank 1, Sensor 2)', severity: 'low', category: 'Emissions' },
  P0140: {
    description: 'O2 Sensor Circuit No Activity Detected (Bank 1, Sensor 2)',
    severity: 'low',
    category: 'Emissions',
  },
  P0141: {
    description: 'O2 Sensor Heater Circuit Malfunction (Bank 1, Sensor 2)',
    severity: 'low',
    category: 'Emissions',
  },
  P0150: { description: 'O2 Sensor Circuit Malfunction (Bank 2, Sensor 1)', severity: 'medium', category: 'Emissions' },
  P0151: { description: 'O2 Sensor Circuit Low Voltage (Bank 2, Sensor 1)', severity: 'medium', category: 'Emissions' },
  P0152: {
    description: 'O2 Sensor Circuit High Voltage (Bank 2, Sensor 1)',
    severity: 'medium',
    category: 'Emissions',
  },
  P0153: {
    description: 'O2 Sensor Circuit Slow Response (Bank 2, Sensor 1)',
    severity: 'medium',
    category: 'Emissions',
  },
  P0154: {
    description: 'O2 Sensor Circuit No Activity Detected (Bank 2, Sensor 1)',
    severity: 'medium',
    category: 'Emissions',
  },
  P0155: {
    description: 'O2 Sensor Heater Circuit Malfunction (Bank 2, Sensor 1)',
    severity: 'low',
    category: 'Emissions',
  },
  P0156: { description: 'O2 Sensor Circuit Malfunction (Bank 2, Sensor 2)', severity: 'low', category: 'Emissions' },
  P0157: { description: 'O2 Sensor Circuit Low Voltage (Bank 2, Sensor 2)', severity: 'low', category: 'Emissions' },
  P0158: { description: 'O2 Sensor Circuit High Voltage (Bank 2, Sensor 2)', severity: 'low', category: 'Emissions' },
  P0161: {
    description: 'O2 Sensor Heater Circuit Malfunction (Bank 2, Sensor 2)',
    severity: 'low',
    category: 'Emissions',
  },
  P0171: { description: 'System Too Lean (Bank 1)', severity: 'medium', category: 'Air/Fuel' },
  P0172: { description: 'System Too Rich (Bank 1)', severity: 'medium', category: 'Air/Fuel' },
  P0174: { description: 'System Too Lean (Bank 2)', severity: 'medium', category: 'Air/Fuel' },
  P0175: { description: 'System Too Rich (Bank 2)', severity: 'medium', category: 'Air/Fuel' },
  P0190: { description: 'Fuel Rail Pressure Sensor Circuit Malfunction', severity: 'high', category: 'Fuel System' },
  P0191: {
    description: 'Fuel Rail Pressure Sensor Circuit Range/Performance',
    severity: 'high',
    category: 'Fuel System',
  },
  P0192: { description: 'Fuel Rail Pressure Sensor Circuit Low Input', severity: 'high', category: 'Fuel System' },
  P0193: { description: 'Fuel Rail Pressure Sensor Circuit High Input', severity: 'high', category: 'Fuel System' },
  P0200: { description: 'Injector Circuit Malfunction', severity: 'high', category: 'Fuel System' },
  P0201: { description: 'Injector Circuit Malfunction — Cylinder 1', severity: 'high', category: 'Fuel System' },
  P0202: { description: 'Injector Circuit Malfunction — Cylinder 2', severity: 'high', category: 'Fuel System' },
  P0203: { description: 'Injector Circuit Malfunction — Cylinder 3', severity: 'high', category: 'Fuel System' },
  P0204: { description: 'Injector Circuit Malfunction — Cylinder 4', severity: 'high', category: 'Fuel System' },
  P0205: { description: 'Injector Circuit Malfunction — Cylinder 5', severity: 'high', category: 'Fuel System' },
  P0206: { description: 'Injector Circuit Malfunction — Cylinder 6', severity: 'high', category: 'Fuel System' },
  P0207: { description: 'Injector Circuit Malfunction — Cylinder 7', severity: 'high', category: 'Fuel System' },
  P0208: { description: 'Injector Circuit Malfunction — Cylinder 8', severity: 'high', category: 'Fuel System' },
  P0217: { description: 'Engine Coolant Over Temperature Condition', severity: 'high', category: 'Cooling' },
  P0218: { description: 'Transmission Fluid Over Temperature Condition', severity: 'high', category: 'Transmission' },
  P0219: { description: 'Engine Overspeed Condition', severity: 'high', category: 'Engine' },
  P0220: {
    description: 'Throttle/Pedal Position Sensor B Circuit Malfunction',
    severity: 'high',
    category: 'Throttle',
  },
  P0230: { description: 'Fuel Pump Primary Circuit Malfunction', severity: 'high', category: 'Fuel System' },
  P0234: { description: 'Turbocharger/Supercharger Overboost Condition', severity: 'high', category: 'Boost' },
  P0299: { description: 'Turbocharger/Supercharger Underboost Condition', severity: 'medium', category: 'Boost' },

  // Ignition & Misfire (P0300-P0399)
  P0300: { description: 'Random/Multiple Cylinder Misfire Detected', severity: 'high', category: 'Ignition' },
  P0301: { description: 'Cylinder 1 Misfire Detected', severity: 'high', category: 'Ignition' },
  P0302: { description: 'Cylinder 2 Misfire Detected', severity: 'high', category: 'Ignition' },
  P0303: { description: 'Cylinder 3 Misfire Detected', severity: 'high', category: 'Ignition' },
  P0304: { description: 'Cylinder 4 Misfire Detected', severity: 'high', category: 'Ignition' },
  P0305: { description: 'Cylinder 5 Misfire Detected', severity: 'high', category: 'Ignition' },
  P0306: { description: 'Cylinder 6 Misfire Detected', severity: 'high', category: 'Ignition' },
  P0307: { description: 'Cylinder 7 Misfire Detected', severity: 'high', category: 'Ignition' },
  P0308: { description: 'Cylinder 8 Misfire Detected', severity: 'high', category: 'Ignition' },
  P0309: { description: 'Cylinder 9 Misfire Detected', severity: 'high', category: 'Ignition' },
  P0310: { description: 'Cylinder 10 Misfire Detected', severity: 'high', category: 'Ignition' },
  P0311: { description: 'Cylinder 11 Misfire Detected', severity: 'high', category: 'Ignition' },
  P0312: { description: 'Cylinder 12 Misfire Detected', severity: 'high', category: 'Ignition' },
  P0316: {
    description: 'Engine Misfire Detected on Startup (First 1000 Revolutions)',
    severity: 'medium',
    category: 'Ignition',
  },
  P0325: { description: 'Knock Sensor 1 Circuit Malfunction (Bank 1)', severity: 'medium', category: 'Ignition' },
  P0327: { description: 'Knock Sensor 1 Circuit Low Input (Bank 1)', severity: 'medium', category: 'Ignition' },
  P0328: { description: 'Knock Sensor 1 Circuit High Input (Bank 1)', severity: 'medium', category: 'Ignition' },
  P0330: { description: 'Knock Sensor 2 Circuit Malfunction (Bank 2)', severity: 'medium', category: 'Ignition' },
  P0335: { description: 'Crankshaft Position Sensor A Circuit Malfunction', severity: 'high', category: 'Timing' },
  P0336: { description: 'Crankshaft Position Sensor A Range/Performance', severity: 'high', category: 'Timing' },
  P0340: {
    description: 'Camshaft Position Sensor A Circuit Malfunction (Bank 1)',
    severity: 'high',
    category: 'Timing',
  },
  P0341: { description: 'Camshaft Position Sensor A Range/Performance (Bank 1)', severity: 'high', category: 'Timing' },
  P0344: {
    description: 'Camshaft Position Sensor A Circuit Intermittent (Bank 1)',
    severity: 'medium',
    category: 'Timing',
  },
  P0345: {
    description: 'Camshaft Position Sensor A Circuit Malfunction (Bank 2)',
    severity: 'high',
    category: 'Timing',
  },
  P0350: { description: 'Ignition Coil Primary/Secondary Circuit Malfunction', severity: 'high', category: 'Ignition' },
  P0351: {
    description: 'Ignition Coil A Primary/Secondary Circuit Malfunction',
    severity: 'high',
    category: 'Ignition',
  },
  P0352: {
    description: 'Ignition Coil B Primary/Secondary Circuit Malfunction',
    severity: 'high',
    category: 'Ignition',
  },
  P0353: {
    description: 'Ignition Coil C Primary/Secondary Circuit Malfunction',
    severity: 'high',
    category: 'Ignition',
  },
  P0354: {
    description: 'Ignition Coil D Primary/Secondary Circuit Malfunction',
    severity: 'high',
    category: 'Ignition',
  },
  P0355: {
    description: 'Ignition Coil E Primary/Secondary Circuit Malfunction',
    severity: 'high',
    category: 'Ignition',
  },
  P0356: {
    description: 'Ignition Coil F Primary/Secondary Circuit Malfunction',
    severity: 'high',
    category: 'Ignition',
  },
  P0365: {
    description: 'Camshaft Position Sensor B Circuit Malfunction (Bank 1)',
    severity: 'medium',
    category: 'Timing',
  },

  // Emissions, EGR, Catalyst & EVAP (P0400-P0499)
  P0400: { description: 'Exhaust Gas Recirculation (EGR) Flow Malfunction', severity: 'low', category: 'Emissions' },
  P0401: {
    description: 'Exhaust Gas Recirculation (EGR) Flow Insufficient Detected',
    severity: 'low',
    category: 'Emissions',
  },
  P0402: {
    description: 'Exhaust Gas Recirculation (EGR) Flow Excessive Detected',
    severity: 'medium',
    category: 'Emissions',
  },
  P0404: {
    description: 'Exhaust Gas Recirculation (EGR) Control Circuit Range/Performance',
    severity: 'low',
    category: 'Emissions',
  },
  P0410: { description: 'Secondary Air Injection System Malfunction', severity: 'low', category: 'Emissions' },
  P0411: {
    description: 'Secondary Air Injection System Incorrect Flow Detected',
    severity: 'low',
    category: 'Emissions',
  },
  P0420: {
    description: 'Catalyst System Efficiency Below Threshold (Bank 1)',
    severity: 'medium',
    category: 'Emissions',
  },
  P0421: {
    description: 'Warm Up Catalyst Efficiency Below Threshold (Bank 1)',
    severity: 'medium',
    category: 'Emissions',
  },
  P0430: {
    description: 'Catalyst System Efficiency Below Threshold (Bank 2)',
    severity: 'medium',
    category: 'Emissions',
  },
  P0440: { description: 'Evaporative Emission (EVAP) System Malfunction', severity: 'low', category: 'EVAP' },
  P0441: { description: 'EVAP System Incorrect Purge Flow', severity: 'low', category: 'EVAP' },
  P0442: { description: 'EVAP System Leak Detected (Small Leak)', severity: 'low', category: 'EVAP' },
  P0443: { description: 'EVAP System Purge Control Valve Circuit Malfunction', severity: 'low', category: 'EVAP' },
  P0446: { description: 'EVAP System Vent Control Circuit Malfunction', severity: 'low', category: 'EVAP' },
  P0449: { description: 'EVAP System Vent Valve/Solenoid Circuit Malfunction', severity: 'low', category: 'EVAP' },
  P0451: { description: 'EVAP System Pressure Sensor Range/Performance', severity: 'low', category: 'EVAP' },
  P0452: { description: 'EVAP System Pressure Sensor Low Input', severity: 'low', category: 'EVAP' },
  P0453: { description: 'EVAP System Pressure Sensor High Input', severity: 'low', category: 'EVAP' },
  P0455: { description: 'EVAP System Leak Detected (Gross Leak / No Flow)', severity: 'low', category: 'EVAP' },
  P0456: { description: 'EVAP System Leak Detected (Very Small Leak)', severity: 'low', category: 'EVAP' },
  P0457: { description: 'EVAP System Leak Detected (Fuel Cap Loose/Off)', severity: 'low', category: 'EVAP' },
  P0460: { description: 'Fuel Level Sensor Circuit Malfunction', severity: 'low', category: 'Fuel System' },
  P0461: { description: 'Fuel Level Sensor Circuit Range/Performance', severity: 'low', category: 'Fuel System' },
  P0480: { description: 'Cooling Fan 1 Control Circuit Malfunction', severity: 'high', category: 'Cooling' },
  P0481: { description: 'Cooling Fan 2 Control Circuit Malfunction', severity: 'medium', category: 'Cooling' },

  // Speed, Idle, Charging & ECU (P0500-P0699)
  P0500: { description: 'Vehicle Speed Sensor (VSS) A Malfunction', severity: 'medium', category: 'Drivetrain' },
  P0505: { description: 'Idle Air Control System Malfunction', severity: 'medium', category: 'Air/Fuel' },
  P0506: { description: 'Idle Air Control System RPM Lower Than Expected', severity: 'medium', category: 'Air/Fuel' },
  P0507: { description: 'Idle Air Control System RPM Higher Than Expected', severity: 'medium', category: 'Air/Fuel' },
  P0520: { description: 'Engine Oil Pressure Sensor/Switch Circuit Malfunction', severity: 'high', category: 'Engine' },
  P0524: { description: 'Engine Oil Pressure Too Low', severity: 'high', category: 'Engine' },
  P0560: { description: 'System Voltage Malfunction', severity: 'medium', category: 'Electrical' },
  P0562: { description: 'System Voltage Low', severity: 'medium', category: 'Electrical' },
  P0563: { description: 'System Voltage High', severity: 'high', category: 'Electrical' },
  P0601: { description: 'Internal Control Module Memory Check Sum Error', severity: 'high', category: 'ECU' },
  P0606: { description: 'ECM/PCM Processor Fault', severity: 'high', category: 'ECU' },
  P0620: { description: 'Generator/Alternator Control Circuit Malfunction', severity: 'high', category: 'Electrical' },
  P0622: { description: 'Generator Field/F Terminal Circuit Malfunction', severity: 'high', category: 'Electrical' },

  // Transmission (P0700-P0899)
  P0700: { description: 'Transmission Control System (MIL Request)', severity: 'high', category: 'Transmission' },
  P0705: {
    description: 'Transmission Range Sensor Circuit Malfunction (PRNDL Input)',
    severity: 'medium',
    category: 'Transmission',
  },
  P0715: {
    description: 'Input/Turbine Speed Sensor A Circuit Malfunction',
    severity: 'high',
    category: 'Transmission',
  },
  P0720: { description: 'Output Speed Sensor Circuit Malfunction', severity: 'high', category: 'Transmission' },
  P0730: { description: 'Incorrect Gear Ratio', severity: 'high', category: 'Transmission' },
  P0731: { description: 'Gear 1 Incorrect Ratio', severity: 'high', category: 'Transmission' },
  P0732: { description: 'Gear 2 Incorrect Ratio', severity: 'high', category: 'Transmission' },
  P0733: { description: 'Gear 3 Incorrect Ratio', severity: 'high', category: 'Transmission' },
  P0734: { description: 'Gear 4 Incorrect Ratio', severity: 'high', category: 'Transmission' },
  P0740: { description: 'Torque Converter Clutch Circuit Malfunction', severity: 'medium', category: 'Transmission' },
  P0741: {
    description: 'Torque Converter Clutch Circuit Performance or Stuck Off',
    severity: 'medium',
    category: 'Transmission',
  },
  P0750: { description: 'Shift Solenoid A Malfunction', severity: 'high', category: 'Transmission' },
  P0755: { description: 'Shift Solenoid B Malfunction', severity: 'high', category: 'Transmission' },

  // Extended Generic Powertrain (P2000-P2599)
  P2004: {
    description: 'Intake Manifold Runner Control Stuck Open (Bank 1)',
    severity: 'medium',
    category: 'Air/Fuel',
  },
  P2096: { description: 'Post Catalyst Fuel Trim System Too Lean (Bank 1)', severity: 'medium', category: 'Emissions' },
  P2097: { description: 'Post Catalyst Fuel Trim System Too Rich (Bank 1)', severity: 'medium', category: 'Emissions' },
  P2101: {
    description: 'Throttle Actuator Control Motor Circuit Range/Performance',
    severity: 'high',
    category: 'Throttle',
  },
  P2111: { description: 'Throttle Actuator Control System — Stuck Open', severity: 'high', category: 'Throttle' },
  P2119: {
    description: 'Throttle Actuator Control Throttle Body Range/Performance',
    severity: 'high',
    category: 'Throttle',
  },
  P2135: {
    description: 'Throttle/Pedal Position Sensor A/B Voltage Correlation',
    severity: 'high',
    category: 'Throttle',
  },
  P2138: {
    description: 'Throttle/Pedal Position Sensor D/E Voltage Correlation',
    severity: 'high',
    category: 'Throttle',
  },
  P2177: { description: 'System Too Lean Off Idle (Bank 1)', severity: 'medium', category: 'Air/Fuel' },
  P2187: { description: 'System Too Lean at Idle (Bank 1)', severity: 'medium', category: 'Air/Fuel' },
  P2188: { description: 'System Too Rich at Idle (Bank 1)', severity: 'medium', category: 'Air/Fuel' },
  P2195: {
    description: 'O2 Sensor Signal Biased/Stuck Lean (Bank 1, Sensor 1)',
    severity: 'medium',
    category: 'Emissions',
  },
  P2196: {
    description: 'O2 Sensor Signal Biased/Stuck Rich (Bank 1, Sensor 1)',
    severity: 'medium',
    category: 'Emissions',
  },
  P219A: { description: 'Bank 1 Air-Fuel Ratio Imbalance', severity: 'medium', category: 'Air/Fuel' },
  P2270: {
    description: 'O2 Sensor Signal Biased/Stuck Lean (Bank 1, Sensor 2)',
    severity: 'low',
    category: 'Emissions',
  },
  P2271: {
    description: 'O2 Sensor Signal Biased/Stuck Rich (Bank 1, Sensor 2)',
    severity: 'low',
    category: 'Emissions',
  },
  P2422: { description: 'EVAP System Vent Valve Stuck Closed', severity: 'low', category: 'EVAP' },
  P2453: {
    description: 'Diesel Particulate Filter (DPF) Differential Pressure Sensor Range/Performance',
    severity: 'high',
    category: 'Emissions',
  },
  P2463: {
    description: 'Diesel Particulate Filter (DPF) Restriction — Soot Accumulation',
    severity: 'high',
    category: 'Emissions',
  },

  // Common Chassis, Body & Network Codes (C / B / U)
  C0035: { description: 'Left Front Wheel Speed Sensor Circuit', severity: 'high', category: 'ABS/Brakes' },
  C0040: { description: 'Right Front Wheel Speed Sensor Circuit', severity: 'high', category: 'ABS/Brakes' },
  C0045: { description: 'Left Rear Wheel Speed Sensor Circuit', severity: 'high', category: 'ABS/Brakes' },
  C0050: { description: 'Right Rear Wheel Speed Sensor Circuit', severity: 'high', category: 'ABS/Brakes' },
  C0265: { description: 'EBCM Motor Relay Circuit Malfunction', severity: 'high', category: 'ABS/Brakes' },
  B0100: {
    description: 'Electronic Frontal Sensor 1 Malfunction (SRS/Airbag)',
    severity: 'high',
    category: 'Safety/SRS',
  },
  B1000: { description: 'ECU Malfunction (Body Control Module)', severity: 'medium', category: 'Body' },
  U0001: { description: 'High Speed CAN Communication Bus Fault', severity: 'high', category: 'Network' },
  U0073: { description: 'Control Module Communication Bus A Off', severity: 'high', category: 'Network' },
  U0100: { description: 'Lost Communication With ECM/PCM A', severity: 'high', category: 'Network' },
  U0101: {
    description: 'Lost Communication With Transmission Control Module (TCM)',
    severity: 'high',
    category: 'Network',
  },
  U0121: {
    description: 'Lost Communication With Anti-Lock Brake System (ABS) Module',
    severity: 'high',
    category: 'Network',
  },
  U0140: { description: 'Lost Communication With Body Control Module (BCM)', severity: 'medium', category: 'Network' },
  U0155: {
    description: 'Lost Communication With Instrument Panel Cluster (IPC)',
    severity: 'medium',
    category: 'Network',
  },
  U0401: { description: 'Invalid Data Received From ECM/PCM A', severity: 'medium', category: 'Network' },
};

const SUBSYSTEM_FALLBACK: Readonly<Record<string, string>> = {
  '0': 'Fuel and Air Metering and Auxiliary Emission Controls',
  '1': 'Fuel and Air Metering',
  '2': 'Fuel and Air Metering (Injector Circuit)',
  '3': 'Ignition System or Misfire',
  '4': 'Auxiliary Emission Controls',
  '5': 'Vehicle Speed Control and Idle Control System',
  '6': 'Computer and Auxiliary Output Circuits',
  '7': 'Transmission',
  '8': 'Transmission',
  '9': 'Transmission',
  A: 'Hybrid Propulsion',
  B: 'Hybrid Propulsion',
  C: 'Hybrid Propulsion',
};

/**
 * Look up a human-readable description, severity, and category for an SAE J2012 DTC.
 */
export function lookupDtcInfo(code: string): DtcCatalogEntry {
  const normalized = code.trim().toUpperCase();
  const known = DTC_CATALOG[normalized];
  if (known) {
    return known;
  }

  const prefix = normalized[0] ?? 'P';
  const scope = normalized[1] === '1' || normalized[1] === '3' ? 'Manufacturer-Specific' : 'Generic';

  if (prefix === 'P') {
    const sub = SUBSYSTEM_FALLBACK[normalized[2] ?? ''] ?? 'Powertrain';
    return {
      description: `${scope} Powertrain Fault — ${sub} (${normalized})`,
      severity: normalized[2] === '3' || normalized[2] === '7' ? 'high' : 'medium',
      category: sub,
    };
  }
  if (prefix === 'C') {
    return { description: `${scope} Chassis Fault (${normalized})`, severity: 'medium', category: 'Chassis' };
  }
  if (prefix === 'B') {
    return { description: `${scope} Body System Fault (${normalized})`, severity: 'low', category: 'Body' };
  }
  return {
    description: `${scope} Network Communication Fault (${normalized})`,
    severity: 'medium',
    category: 'Network',
  };
}
