# SPANDAN - POLICE VITAL MONITORING SYSTEM
## USER MANUAL & OPERATING GUIDE / વપરાશકર્તા માર્ગદર્શિકા અને માર્ગદર્શન

> [!NOTE]
> This document is structured for copy-pasting directly into a Microsoft Word file. It contains comprehensive operating details in both English and Gujarati, referencing the screen layouts and workflows pictured in the application screenshots.
>
> આ દસ્તાવેજ સીદો માઇક્રોસોફ્ટ વર્ડ ફાઇલમાં કોપી-પેસ્ટ કરવા માટે બનાવવામાં આવ્યો છે. તેમાં એપ્લિકેશનના સ્ક્રીનશોટમાં દર્શાવેલ સ્ક્રીન લેઆઉટ અને પ્રક્રિયાઓનો ઉલ્લેખ કરીને અંગ્રેજી અને ગુજરાતીમાં સંપૂર્ણ માહિતી આપવામાં આવી છે.

---

# PART 1: ENGLISH VERSION

## Table of Contents
1. **Introduction to Spandan App**
2. **First-Time Setup & Hardware Requirements**
3. **Login Procedure (Officer Authentication)**
4. **Device Scanning & Pairing (BLE Connection)**
5. **Services Configuration & Troubleshooting (Bluetooth & Location)**
6. **Vitals Monitoring & Emergency Alerts (Field Usage)**

---

### 1. Introduction to Spandan App
The **Spandan Mobile App** is a vital sign monitoring and tracking bridge designed for Gujarat Police officers on active duty. The application connects to authorized police-grade wearable sensors via Bluetooth Low Energy (BLE), tracks the officer's physiological metrics (Heart Rate, SpO2, and Body Temperature) in real-time, tags them with GPS coordinates (including altitude), and securely transmits the encrypted data stream to the Command Center server. This ensures real-time health tracking and safety monitoring of field personnel.

---

### 2. First-Time Setup & Hardware Requirements
To ensure smooth functioning of the application, officers must prepare their mobile devices as follows:
*   **Operating System**: Android 8.0+ or iOS 13+
*   **Hardware Connectivity**: Bluetooth (BLE support) and Location services (GPS) must be enabled at all times during duty.
*   **Internet Connectivity**: Mobile data or Wi-Fi is required to authenticate, sync profile details, and stream vitals to the server.
*   **Wearable Sensor**: Official police-grade BLE wearable band.

---

### 3. Login Procedure (Officer Authentication)
Refer to **Screenshot 1** (Empty Login Screen) and **Screenshot 2** (Filled Login Screen).

#### A. Selecting Login Type
Officers can authenticate using one of three credentials displayed as tabs at the top of the login panel:
1.  **Special Number (વિશેષ નંબર)**: Used for high-frequency internal logins (default).
2.  **Mobile Number (મોબાઇલ નંબર)**: Requires Password + OTP verification.
3.  **Email ID (ઇમેઇલ આઈડી)**: Requires Password + OTP verification.

#### B. Step-by-Step Login Instructions
1.  **Select Tab**: Choose your login type (e.g., tap on **Special Number**).
2.  **Enter ID**: Type your registered login credential (e.g., `SO-1603` as shown in Screenshot 2).
3.  **Enter Password**: Type your personal password. Tap the **Eye Icon** on the right side of the password field to toggle password visibility (hidden/visible).
4.  **Solve Captcha**: 
    *   An arithmetic sum is displayed on the left (e.g., `9 + 3 =`).
    *   Solve the math and enter the correct answer in the **Captcha** input field (e.g., enter `12` as shown in Screenshot 2).
    *   If the equation is unclear, tap the **Refresh Icon (↻)** to load a new Captcha.
5.  **Submit**: Tap the dark blue **Log In (પ્રવેશ કરો)** button.
6.  **Recovery**: If you forget your password, tap the **Forgot Password? (પાસવર્ડ ભૂલી ગયા છો?)** link below the button to start the verification and reset process.
7.  **Reference Links**: The bottom of the screen provides quick links for the **User Manual (વપરાશકર્તા માર્ગદર્શિકા)** and **User Training (વપરાશકર્તા તાલીમ)** modules.

---

### 4. Device Scanning & Pairing (BLE Connection)
Refer to **Screenshot 3** (Device Scanner Screen).

Once logged in, the officer is directed to the **Device Scanner (ડિવાઈસ સ્કેનર)** screen to connect their wearable sensor.

#### A. Status Bar Details
*   **Server Connection Bar (Green)**: Indicates server connection status. Shows `● Connected to Server | Global Mode: Online` (`● સર્વર સાથે જોડાયેલ છે | ગ્લોબલ મોડ: ઓનલાઇન`). This confirms the app is actively communicating with the command center.
*   **Device Status Bar (Grey/Green)**: Displays the state of the wearable device. Displays `● Device Offline` (`● ડિવાઇસ ઓફલાઇન`) when no sensor is linked. Tap the **Scan Now** button next to it to refresh.
*   **Security Mode Indicator (Blue)**: Shows active secure modes such as `Secure MAC Lock | SUBDISTRICT_OFFICER MODE | Status: Unlocked` (`સુરક્ષિત MAC લોક | SUBDISTRICT_OFFICER MODE | સ્થિતિ: અનલોક`).

#### B. Step-by-Step Pairing Instructions
1.  **Turn On Sensor**: Ensure your wearable sensor is powered on and within 2 meters of your mobile phone.
2.  **Initiate Scan**: Tap the **Start Scan (સ્કેન શરૂ કરો)** button in the middle of the screen.
3.  **Select Device**: The app will display a list of discovered nearby Bluetooth devices with their names (e.g., `HIMANSHU`, `Series 32`, `KHUSHALI's A15`), MAC Addresses (e.g., `F4:26:79:38:CC:90`), and signal strengths (RSSI value; closer to 0 means stronger signal).
4.  **Connect**: Tap the **Connect (કનેક્ટ કરો)** button next to your assigned device name.
5.  **Verification**: Upon pairing, the status dot will turn green, the status will update to "Connected", and the app will begin retrieving real-time vitals.

---

### 5. Services Configuration & Troubleshooting (Bluetooth & Location)
Refer to **Screenshot 4** and **Screenshot 5** (Services Disabled Popups).

To safeguard data transmission and ensure GPS location tagging, the application performs a hardware check. If Bluetooth or Location services are turned off, a modal dialog titled **"Services Disabled" (સેવાઓ બંધ છે)** appears.

#### A. Handling Bluetooth & Location Prompts
*   **When Both Services are Disabled (Screenshot 4)**:
    *   The dialog message states: *"Please enable both Bluetooth and Location services to use this app."* (`આ એપનો ઉપયોગ કરવા માટે કૃપા કરીને બ્લૂટૂથ અને લોકેશન બંને સેવાઓ ચાલુ કરો.`)
    *   **Cancel (રદ કરો)**: Closes the dialog (Note: BLE scanning will not function).
    *   **Enable Bluetooth (બ્લૂટૂથ ચાલુ કરો)**: Triggers an automatic system command to toggle Bluetooth hardware on.
    *   **Open Location Settings (લોકેશન સેટિંગ્સ ખોલો)**: Redirects the officer to the phone's system settings to switch on Location/GPS.
*   **When Location is Disabled but Bluetooth is Enabled (Screenshot 5)**:
    *   The dialog dynamically updates to present only two options: **Cancel (રદ કરો)** and **Open Location Settings (લોકેશન સેટિંગ્સ ખોલો)**.
    *   Tap **Open Location Settings** to turn on GPS. Once GPS is active, the popup closes automatically, and normal scanning resumes.

---

### 6. Vitals Monitoring & Emergency Alerts (Field Usage)
During active monitoring shifts:
*   **Data Streaming**: Vitals are recorded at set intervals (e.g., every 5, 10, or 30 seconds) and sent to the server.
*   **Offline Data Vault**: If cellular connectivity is lost, the app saves data packets securely on local memory. The status will display `Offline: Data Saved` and automatically upload/sync the history when internet service is restored.
*   **Emergency Alert (Haptics)**: If an officer's vitals cross safety thresholds (e.g., high Heart Rate > 120 BPM, low SpO2 < 92%, or high fever/temperature), the app will vibrate with distinct pulse patterns and push high-priority notifications to warn the officer.

---
---

# PART 2: GUJARATI VERSION (ગુજરાતી આવૃત્તિ)

## અનુક્રમણિકા
1. **સ્પંદન એપ્લિકેશનનો પરિચય**
2. **પ્રથમ વખત સેટઅપ અને હાર્ડવેર આવશ્યકતાઓ**
3. **લોગિન પ્રક્રિયા (અધિકારી પ્રમાણીકરણ)**
4. **ડિવાઇસ સ્કેનિંગ અને પેરિંગ (BLE કનેક્શન)**
5. **સેવાઓ ગોઠવણી અને મુશ્કેલીનિવારણ (બ્લૂટૂથ અને લોકેશન)**
6. **મહત્વપૂર્ણ સ્વાસ્થ્ય માપદંડ મોનિટરિંગ અને કટોકટી ચેતવણીઓ**

---

### ૧. સ્પંદન એપ્લિકેશનનો પરિચય
**સ્પંદન મોબાઇલ એપ્લિકેશન** એ ગુજરાત પોલીસના ફરજ પરના અધિકારીઓ માટે રચાયેલ શારીરિક સ્વાસ્થ્ય મોનિટરિંગ સિસ્ટમ છે. આ એપ્લિકેશન બ્લૂટૂથ લો એનર્જી (BLE) દ્વારા અધિકૃત પોલીસ સેન્સર સાથે જોડાય છે. તે અધિકારીના ધબકારા (Heart Rate), ઓક્સિજન સ્તર (SpO2), અને તાપમાન (Temperature) જેવા મહત્વપૂર્ણ સ્વાસ્થ્ય માપદંડોને રીઅલ-ટાઇમમાં ટ્રેક કરે છે, અને તેને જીપીએસ (GPS) લોકેશન સાથે લિંક કરીને કમાન્ડ સેન્ટર સર્વર પર સુરક્ષિત રીતે મોકલે છે.

---

### ૨. પ્રથમ વખત સેટઅપ અને હાર્ડવેર આવશ્યકતાઓ
એપ્લિકેશનની સુચારુ કામગીરી માટે, અધિકારીઓએ તેમના મોબાઇલ ઉપકરણને નીચે મુજબ તૈયાર કરવું આવશ્યક છે:
*   **ઓપરેટિંગ સિસ્ટમ**: એન્ડ્રોઇડ 8.0+ અથવા આઇઓએસ 13+
*   **હાર્ડવેર સેટિંગ્સ**: ફરજ દરમિયાન બ્લૂટૂથ (Bluetooth) અને લોકેશન (GPS) સેવાઓ હંમેશા ચાલુ રાખવી ફરજિયાત છે.
*   **ઇન્ટરનેટ સુવિધા**: લોગિન કરવા, અધિકારીની પ્રોફાઇલ વિગતો મેળવવા અને ડેટા સર્વર પર મોકલવા માટે મોબાઇલ ડેટા અથવા વાઇ-ફાઇ જરૂરી છે.
*   **સેન્સર ડિવાઇસ**: વિભાગ દ્વારા ફાળવવામાં આવેલ સત્તાવાર બ્લૂટૂથ સેન્સર બેન્ડ.

---

### ૩. લોગિન પ્રક્રિયા (અધિકારી પ્રમાણીકરણ)
જુઓ: **સ્ક્રીનશોટ ૧** (ખાલી લોગિન સ્ક્રીન) અને **સ્ક્રીનશોટ ૨** (ભરેલી લોગિન સ્ક્રીન).

#### A. લોગિન પ્રકાર પસંદ કરવો
અધિકારીઓ લોગિન પૃષ્ઠની ટોચ પર આપેલ ત્રણમાંથી કોઈપણ એક વિકલ્પ પસંદ કરીને પ્રવેશ કરી શકે છે:
1.  **વિશેષ નંબર**: વિભાગીય આઈડી દ્વારા ઝડપી લોગિન માટેનો મુખ્ય વિકલ્પ (ડિફોલ્ટ).
2.  **મોબાઇલ નંબર**: પાસવર્ડ + OTP વેરિફિકેશનની જરૂર પડે છે.
3.  **ઇમેઇલ આઈડી**: પાસવર્ડ + OTP વેરિફિકેશનની જરૂર પડે છે.

#### B. લોગિન માટેની ક્રમશઃ સૂચનાઓ
1.  **ટેબ પસંદ કરો**: તમારો લોગિન વિકલ્પ પસંદ કરો (દા.ત., **વિશેષ નંબર** પર ક્લિક કરો).
2.  **આઈડી દાખલ કરો**: તમારો નોંધાયેલ આઈડી નંબર લખો (દા.ત., સ્ક્રીનશોટ ૨ માં દર્શાવ્યા મુજબ `SO-1603`).
3.  **પાસવર્ડ દાખલ કરો**: તમારો પાસવર્ડ ટાઇપ કરો. પાસવર્ડ જોવા અથવા છુપાવવા માટે ફીલ્ડની જમણી બાજુએ આપેલા **આંખના ચિહ્ન (👁️)** પર ક્લિક કરો.
4.  **કેપ્ચા (Captcha) ઉકેલો**:
    *   ડાબી બાજુએ ગણિતનો એક સરળ કોયડો દર્શાવવામાં આવશે (દા.ત. `9 + 3 =`).
    *   આ કોયડો ઉકેલીને સાચો જવાબ **Captcha** ના ખાનામાં લખો (દા.ત., સ્ક્રીનશોટ ૨ મુજબ `12` લખો).
    *   જો કોયડો બરાબર ન ઉકેલાય અથવા અક્ષરો સ્પષ્ટ ન હોય, તો નવો કોયડો મેળવવા માટે **રિફ્રેશ ચિહ્ન (↻)** પર ક્લિક કરો.
5.  **સબમિટ કરો**: બધી વિગતો ભર્યા પછી, ઘેરા વાદળી રંગના **પ્રવેશ કરો** બટન પર ક્લિક કરો.
6.  **પાસવર્ડ પુનઃપ્રાપ્તિ**: જો તમે પાસવર્ડ ભૂલી ગયા હોવ, તો બટનની નીચે આપેલ લિંક **પાસવર્ડ ભૂલી ગયા છો?** પર ક્લિક કરી નવીનતમ પાસવર્ડ સેટ કરવાની પ્રક્રિયા શરૂ કરો.
7.  **મદદ લિંક્સ**: સ્ક્રીનના તળિયે **વપરાશકર્તા માર્ગદર્શિકા** અને **વપરાશકર્તા તાલીમ** મેળવવા માટેની સીધી લિંક્સ આપવામાં આવી છે.

---

### ૪. ડિવાઇસ સ્કેનિંગ અને પેરિંગ (BLE કનેક્શન)
જુઓ: **સ્ક્રીનશોટ ૩** (ડિવાઇસ સ્કેનર સ્ક્રીન).

લોગિન થયા પછી, અધિકારીને સેન્સર કનેક્ટ કરવા માટે **ડિવાઇસ સ્કેનર** સ્ક્રીન પર મોકલવામાં આવે છે.

#### A. સ્ટેટસ બારની વિગતો
*   **સર્વર જોડાણ બાર (લીલો રંગ)**: સર્વર સાથેનું કનેક્શન દર્શાવે છે. `● સર્વર સાથે જોડાયેલ છે | ગ્લોબલ મોડ: ઓનલાઇન` એવું લખેલું દેખાશે, જે કન્ફર્મ કરે છે કે એપ હેડક્વાર્ટર સાથે જોડાયેલી છે.
*   **ડિવાઇસ સ્ટેટસ બાર (ગ્રે/લીલો રંગ)**: જ્યારે કોઈ સેન્સર જોડાયેલ ન હોય ત્યારે `● ડિવાઇસ ઓફલાઇન` દર્શાવે છે. તેની બાજુમાં આપેલ **Scan Now** બટન દબાવીને ફરીથી સ્કેન કરી શકાય છે.
*   **સુરક્ષા મોડ નિર્દેશક (વાદળી રંગ)**: સક્રિય સુરક્ષિત મોડ દર્શાવે છે જેમ કે: `સુરક્ષિત MAC લોક | SUBDISTRICT_OFFICER MODE | સ્થિતિ: અનલોક`.

#### B. પેરિંગ કરવા માટેની ક્રમશઃ સૂચનાઓ
1.  **સેન્સર ચાલુ કરો**: ખાતરી કરો કે તમારું સેન્સર ડિવાઇસ ચાલુ છે અને તમારા મોબાઇલ ફોનની નજીક (૨ મીટરની અંદર) છે.
2.  **સ્કેન શરૂ કરો**: સ્ક્રીનની મધ્યમાં આપેલા **સ્કેન શરૂ કરો** બટન પર ટેપ કરો.
3.  **ડિવાઇસ પસંદ કરો**: એપ્લિકેશન નજીકના તમામ સક્રિય બ્લૂટૂથ ડિવાઇસની યાદી તેમના નામ (દા.ત., `HIMANSHU`, `Series 32`, `KHUSHALI's A15`), મેક એડ્રેસ (MAC Address) અને સિગ્નલ મજબૂતાઈ (RSSI) સાથે દર્શાવશે.
4.  **કનેક્ટ કરો**: તમારા સેન્સરના નામની સામે આપેલા **કનેક્ટ કરો** બટન પર ક્લિક કરો.
5.  **ચકાસણી**: સફળ જોડાણ (Pairing) પછી સ્ટેટસ ડોટ લીલો થઈ જશે અને એપ રીઅલ-ટાઇમમાં ધબકારા અને તાપમાન દર્શાવવાનું શરૂ કરશે.

---

### ૫. સેવાઓ ગોઠવણી અને મુશ્કેલીનિવારણ (બ્લૂટૂથ અને લોકેશન)
જુઓ: **સ્ક્રીનશોટ ૪** અને **સ્ક્રીનશોટ ૫** (સેવાઓ બંધ છે તે દર્શાવતી પોપ-અપ વિન્ડો).

યોગ્ય ડેટા ટ્રાન્સમિશન અને સચોટ લોકેશન ટ્રેકિંગ માટે, એપ હાર્ડવેર સ્ટેટસ તપાસે છે. જો ફોનમાં બ્લૂટૂથ અથવા લોકેશન (GPS) બંધ હોય, તો **"સેવાઓ બંધ છે"** નામનો એક ડાયલોગ બોક્સ દેખાય છે.

#### A. સેવાઓ સક્રિય કરવા માટેના વિકલ્પો
*   **જ્યારે બંને સેવાઓ બંધ હોય (સ્ક્રીનશોટ ૪)**:
    *   સંદેશ દેખાશે: *"આ એપનો ઉપયોગ કરવા માટે કૃપા કરીને બ્લૂટૂથ અને લોકેશન બંને સેવાઓ ચાલુ કરો."*
    *   **રદ કરો**: ડાયલોગ બંધ કરશે (નોંધ: સેવાઓ ચાલુ કર્યા વિના સેન્સર સ્કેન થશે નહીં).
    *   **બ્લૂટૂથ ચાલુ કરો**: ફોનનું બ્લૂટૂથ ઓટોમેટિકલી ચાલુ કરશે.
    *   **લોકેશન સેટિંગ્સ ખોલો**: જીપીએસ (GPS) ચાલુ કરવા માટે તમને સીધા ફોનની સિસ્ટમ સેટિંગ્સ સ્ક્રીન પર લઈ જશે.
*   **જ્યારે બ્લૂટૂથ ચાલુ હોય પરંતુ લોકેશન (GPS) બંધ હોય (સ્ક્રીનશોટ ૫)**:
    *   ડાયલોગ આપમેળે અપડેટ થઈને ફક્ત બે વિકલ્પો બતાવશે: **રદ કરો** અને **લોકેશન સેટિંગ્સ ખોલો**.
    *   **લોકેશન સેટિંગ્સ ખોલો** પર ટેપ કરીને લોકેશન ઓન કરો. લોકેશન ચાલુ થતાં જ પોપ-અપ બંધ થઈ જશે અને સામાન્ય કામગીરી શરૂ થઈ જશે.

---

### ૬. મહત્વપૂર્ણ સ્વાસ્થ્ય માપદંડ મોનિટરિંગ અને કટોકટી ચેતવણીઓ
એક્ટિવ ડ્યુટી દરમિયાન મોનિટરિંગ પ્રક્રિયા:
*   **ડેટા પ્રસારણ**: તમારા સ્વાસ્થ્યના આંકડા દર ૫, ૧૦ અથવા ૩૦ સેકન્ડે સર્વર પર મોકલવામાં આવે છે.
*   **ઓફલાઇન ડેટા સ્ટોરેજ**: જો નેટવર્ક કનેક્શન તૂટી જાય, તો ડેટા ફોનની ઇન્ટરનલ મેમરીમાં સુરક્ષિત રીતે સંગ્રહિત થાય છે. નેટવર્ક પાછું આવતાં જ તે આપમેળે કમાન્ડ સેન્ટર સર્વર પર સિંક થઈ જાય છે.
*   **કટોકટીની ચેતવણી (વાઇબ્રેશન)**: જો ધબકારા ખૂબ વધી જાય (HR > 120), ઓક્સિજન ઓછો થઈ જાય (SpO2 < 92%), અથવા વધુ તાવ/તાપમાન હોય, તો એપ વિશિષ્ટ વાઇબ્રેશન અને મહત્વપૂર્ણ સૂચનાઓ દ્વારા અધિકારીને તુરંત સાવધાન કરશે.
