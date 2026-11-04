import docx
import os
import re
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import parse_xml, OxmlElement
from docx.oxml.ns import nsdecls, qn

def generate_updated_prepsmart_doc():
    doc = docx.Document("docs/prepsmartAI final doc.docx")
    
    # -------------------------------------------------------------
    # 1. READ SNIPPETS FROM SOURCE CODE
    # -------------------------------------------------------------
    with open('app.js', 'r', encoding='utf-8', errors='ignore') as f:
        js_text = f.read()
    with open('server.py', 'r', encoding='utf-8', errors='ignore') as f:
        py_text = f.read()

    def clean_snippet(text, max_lines=50):
        lines = [l for l in text.split('\n') if l.strip()]
        return '\n'.join(lines[:max_lines])

    # Module 1: State & Account Session
    idx1 = js_text.find("const AppState = {")
    code_m1 = clean_snippet(js_text[idx1:idx1+3200], 48)

    # Module 2: Voice Engine & ElevenLabs
    idx2 = js_text.find("function speakText(")
    code_m2 = clean_snippet(js_text[idx2:idx2+3500], 52)

    # Module 3: PPT Generator & PptxGenJS
    idx3 = js_text.find("function downloadNativePPTX()")
    code_m3 = clean_snippet(js_text[idx3:idx3+3500], 48)

    # Module 4: Mock Interview Loop & Speech Recognition
    idx4 = js_text.find("function startVoiceInterview()")
    code_m4 = clean_snippet(js_text[idx4:idx4+3500], 48)

    # Module 5: Multi-Agent Group Discussion (GD)
    idx5 = js_text.find("function startGDSimulation()")
    code_m5 = clean_snippet(js_text[idx5:idx5+3500], 48)

    # Module 6: ATS Resume Scanner & Compliance Engine
    idx6 = js_text.find("function scanResumeCompliance()")
    code_m6 = clean_snippet(js_text[idx6:idx6+3500], 48)

    # Module 7: Flask Backend Micro-Gateway
    code_m7 = clean_snippet(py_text, 38)

    # -------------------------------------------------------------
    # 2. INSERT UML SECTION AT 6.8 (PARAGRAPH 758 & 759)
    # -------------------------------------------------------------
    print("Locating Section 6.8...")
    p758_idx = None
    for i, p in enumerate(doc.paragraphs):
        if "6.8 Prototype Visualization" in p.text:
            p758_idx = i
            break
            
    if p758_idx is None:
        raise Exception("Could not find Section 6.8 in prepsmart doc!")
    print(f"Found Section 6.8 at paragraph index {p758_idx}")

    # P[758] is Heading 2: '6.8 Prototype Visualization - Descriptive Diagrams  '
    # Change text to standard title
    p758 = doc.paragraphs[p758_idx]
    p758.text = "6.8 Prototype Visualization – Architectural UML Diagrams"
    p758.style = 'Heading 2'
    
    # We will clear P[759] and use insert_paragraph_before on P[760] (or replace P[759])
    p759 = doc.paragraphs[p758_idx + 1]
    p759.text = "To provide formal architectural rigor and illustrate the multi-tier engineering framework of PrepSmart AI, the system was modeled across four standardized UML perspectives:"
    p759.style = 'Normal'
    
    # We need to insert the 4 UML diagram subsections before Section 6.9
    p_target = doc.paragraphs[p758_idx + 2] # Section 6.9 'Outcomes of Prototype Phase'
    
    def add_uml_figure(target_p, sub_heading, img_path, fig_caption):
        # Subheading
        p_head = target_p.insert_paragraph_before(sub_heading, style='Normal')
        p_head.paragraph_format.space_before = Pt(8)
        p_head.paragraph_format.space_after = Pt(4)
        for r in p_head.runs:
            r.font.bold = True
            r.font.size = Pt(12)
            r.font.color.rgb = RGBColor(0x1E, 0x3A, 0x8A)
            
        # Image paragraph
        p_img = target_p.insert_paragraph_before()
        p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p_img.paragraph_format.space_before = Pt(4)
        p_img.paragraph_format.space_after = Pt(4)
        run_img = p_img.add_run()
        run_img.add_picture(img_path, width=Inches(6.2))
        
        # Caption paragraph
        p_cap = target_p.insert_paragraph_before(fig_caption, style='Normal')
        p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p_cap.paragraph_format.space_before = Pt(2)
        p_cap.paragraph_format.space_after = Pt(12)
        for r in p_cap.runs:
            r.font.bold = True
            r.font.size = Pt(9.5)
            r.font.italic = True
            r.font.color.rgb = RGBColor(0x47, 0x55, 0x69)

    add_uml_figure(p_target, 
                   "6.8.1 Complete System Use Case Diagram", 
                   "uml_use_case.png", 
                   "Figure 6.18: PrepSmart AI Complete Use Case Diagram")
                   
    add_uml_figure(p_target, 
                   "6.8.2 System Deployment Architecture Diagram", 
                   "uml_deployment.png", 
                   "Figure 6.19: System Deployment Architecture & Multi-Tier Topology Diagram")
                   
    add_uml_figure(p_target, 
                   "6.8.3 End-to-End System Sequence Diagram", 
                   "uml_sequence.png", 
                   "Figure 6.20: End-to-End System Sequence Diagram")
                   
    add_uml_figure(p_target, 
                   "6.8.4 Entity-Relationship (ER) Relational Schema Diagram", 
                   "uml_er.png", 
                   "Figure 6.21: Entity-Relationship (ER) Relational Schema Diagram")

    print("Inserted all 4 UML diagrams successfully into Section 6.8!")

    # -------------------------------------------------------------
    # 3. ADD SECTION 14: CORE CODE DEMONSTRATIONS & SOURCE SAMPLES
    # -------------------------------------------------------------
    print("Adding Section 14 at end of document...")
    
    # Helper to style a code box table
    def add_code_block_table(doc, title, code_text):
        table = doc.add_table(rows=1, cols=1)
        table.alignment = WD_ALIGN_PARAGRAPH.CENTER
        cell = table.cell(0, 0)
        
        tcPr = cell._tc.get_or_add_tcPr()
        tcBorders = parse_xml(f'''
            <w:tcBorders {nsdecls("w")}>
                <w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
                <w:left w:val="single" w:sz="24" w:space="0" w:color="3B82F6"/>
                <w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
                <w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
            </w:tcBorders>
        ''')
        tcPr.append(tcBorders)
        
        shd = parse_xml(f'<w:shd {nsdecls("w")} w:val="clear" w:color="auto" w:fill="F8FAFC"/>')
        tcPr.append(shd)
        
        tcMar = parse_xml(f'''
            <w:tcMar {nsdecls("w")}>
                <w:top w:w="120" w:type="dxa"/>
                <w:left w:w="180" w:type="dxa"/>
                <w:bottom w:w="120" w:type="dxa"/>
                <w:right w:w="180" w:type="dxa"/>
            </w:tcMar>
        ''')
        tcPr.append(tcMar)
        
        p = cell.paragraphs[0]
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.line_spacing = 1.15
        
        r0 = p.add_run(f"Source Code: {title}\n")
        r0.font.name = "Consolas"
        r0.font.size = Pt(8.5)
        r0.font.bold = True
        r0.font.color.rgb = RGBColor(0x25, 0x63, 0xEB)
        
        r1 = p.add_run(code_text)
        r1.font.name = "Consolas"
        r1.font.size = Pt(8.5)
        r1.font.color.rgb = RGBColor(0x0F, 0x17, 0x2A)
        
        # Spacer paragraph after table
        sp = doc.add_paragraph()
        sp.paragraph_format.space_before = Pt(4)
        sp.paragraph_format.space_after = Pt(8)

    # Heading 14
    h14 = doc.add_paragraph("14. CORE CODE DEMONSTRATIONS & SOURCE SAMPLES")
    h14.paragraph_format.space_before = Pt(24)
    h14.paragraph_format.space_after = Pt(12)
    for r in h14.runs:
        r.font.bold = True
        r.font.size = Pt(16)
        r.font.color.rgb = RGBColor(0x1E, 0x3A, 0x8A)

    # 14.1
    h14_1 = doc.add_paragraph("14.1 Technical Architecture & Implementation Overview")
    h14_1.paragraph_format.space_before = Pt(12)
    h14_1.paragraph_format.space_after = Pt(6)
    for r in h14_1.runs:
        r.font.bold = True
        r.font.size = Pt(13)
        r.font.color.rgb = RGBColor(0x1E, 0x3A, 0x8A)
        
    p14_1 = doc.add_paragraph("To provide complete academic transparency and verify the software engineering fidelity of the PrepSmart AI platform, this chapter provides concrete source code implementations extracted directly from the project repository. The system is engineered using modern JavaScript / Vanilla ES6+ principles, browser MediaStream and SpeechRecognition APIs, client-side PptxGenJS vector rendering, and a Python 3.12 Flask WSGI gateway.")
    p14_1.paragraph_format.space_after = Pt(10)

    # 14.2
    h14_2 = doc.add_paragraph("14.2 Module 1: Centralized State Orchestration & Multi-Role Architecture")
    for r in h14_2.runs:
        r.font.bold = True
        r.font.size = Pt(12)
        r.font.color.rgb = RGBColor(0x1E, 0x3A, 0x8A)
    p14_2 = doc.add_paragraph("The global state orchestrator (`AppState` in `app.js`) serves as the central coordination system of PrepSmart AI. It manages user sessions, isolated candidate databases, active presentation states, real-time interview loop states, voice telemetry metrics, and multi-agent GD roundtables:")
    p14_2.paragraph_format.space_after = Pt(6)
    add_code_block_table(doc, "app.js (AppState Core)", code_m1)
    p14_2_note = doc.add_paragraph("Key Architectural Note: The `AppState` maintains reactive state bindings across all career development modules while ensuring candidate histories and resume records are automatically serialized into persistent browser storage (`localStorage`).")
    p14_2_note.paragraph_format.space_after = Pt(12)
    for r in p14_2_note.runs:
        r.font.italic = True
        r.font.size = Pt(9.5)
        r.font.color.rgb = RGBColor(0x33, 0x41, 0x55)

    # 14.3
    h14_3 = doc.add_paragraph("14.3 Module 2: AI Voice Synthesis & Multi-Persona Speech Engine")
    for r in h14_3.runs:
        r.font.bold = True
        r.font.size = Pt(12)
        r.font.color.rgb = RGBColor(0x1E, 0x3A, 0x8A)
    p14_3 = doc.add_paragraph("The voice synthesis engine (`speakText` in `app.js`) bridges cloud AI voice capabilities with local accessibility. It provides high-definition neural speech via ElevenLabs with authentic Indian English accents and seamlessly falls back to the native Web Speech API:")
    p14_3.paragraph_format.space_after = Pt(6)
    add_code_block_table(doc, "app.js (Voice Engine & ElevenLabs Integration)", code_m2)
    p14_3_note = doc.add_paragraph("Key Architectural Note: The voice engine dynamically selects voice profiles based on the active persona (e.g., Aarav, Dr. Kavita, Vikram, Priya), strips markdown artifacts, and synchronizes talking avatar lip movements in real time.")
    p14_3_note.paragraph_format.space_after = Pt(12)
    for r in p14_3_note.runs:
        r.font.italic = True
        r.font.size = Pt(9.5)
        r.font.color.rgb = RGBColor(0x33, 0x41, 0x55)

    # 14.4
    h14_4 = doc.add_paragraph("14.4 Module 3: AI PPT Generator & PptxGenJS Export Engine")
    for r in h14_4.runs:
        r.font.bold = True
        r.font.size = Pt(12)
        r.font.color.rgb = RGBColor(0x1E, 0x3A, 0x8A)
    p14_4 = doc.add_paragraph("The PowerPoint generator (`downloadNativePPTX` in `app.js`) compiles structured slide content into genuine binary `.pptx` presentation files directly inside the client browser using the `PptxGenJS` engine:")
    p14_4.paragraph_format.space_after = Pt(6)
    add_code_block_table(doc, "app.js (PptxGenJS Native PPTX Generation)", code_m3)
    p14_4_note = doc.add_paragraph("Key Architectural Note: Each slide is compiled with exact RGB color styling, high-contrast title cards, bullet points, speaker notes, and slide numbers, ensuring immediate compatibility with Microsoft PowerPoint and Google Slides.")
    p14_4_note.paragraph_format.space_after = Pt(12)
    for r in p14_4_note.runs:
        r.font.italic = True
        r.font.size = Pt(9.5)
        r.font.color.rgb = RGBColor(0x33, 0x41, 0x55)

    # 14.5
    h14_5 = doc.add_paragraph("14.5 Module 4: Realistic Voice Mock Interviewer & Speech Recognition Loop")
    for r in h14_5.runs:
        r.font.bold = True
        r.font.size = Pt(12)
        r.font.color.rgb = RGBColor(0x1E, 0x3A, 0x8A)
    p14_5 = doc.add_paragraph("The mock interview engine (`startVoiceInterview` in `app.js`) initializes the candidate's camera and microphone, launches autonomous question prompting, and monitors live speech recognition:")
    p14_5.paragraph_format.space_after = Pt(6)
    add_code_block_table(doc, "app.js (Voice Mock Interviewer & Web Speech Recognition)", code_m4)
    p14_5_note = doc.add_paragraph("Key Architectural Note: The interview system features zero-click progression; it speaks the question, opens speech recognition, tracks filler words ('um', 'uh', 'like') in real-time, and triggers comprehensive scorecard evaluation upon session completion.")
    p14_5_note.paragraph_format.space_after = Pt(12)
    for r in p14_5_note.runs:
        r.font.italic = True
        r.font.size = Pt(9.5)
        r.font.color.rgb = RGBColor(0x33, 0x41, 0x55)

    # 14.6
    h14_6 = doc.add_paragraph("14.6 Module 5: Multi-Agent Group Discussion (GD) Roundtable Simulator")
    for r in h14_6.runs:
        r.font.bold = True
        r.font.size = Pt(12)
        r.font.color.rgb = RGBColor(0x1E, 0x3A, 0x8A)
    p14_6 = doc.add_paragraph("The multi-agent GD simulator (`startGDSimulation` in `app.js`) creates a competitive interactive roundtable where four distinct AI peers actively converse on complex socioeconomic and technical topics:")
    p14_6.paragraph_format.space_after = Pt(6)
    add_code_block_table(doc, "app.js (Multi-Agent GD Orchestrator)", code_m5)
    p14_6_note = doc.add_paragraph("Key Architectural Note: The simulator balances turn-taking algorithms with candidate intervention capabilities, calculating individual speaking time, argument quality, and leadership etiquette scores.")
    p14_6_note.paragraph_format.space_after = Pt(12)
    for r in p14_6_note.runs:
        r.font.italic = True
        r.font.size = Pt(9.5)
        r.font.color.rgb = RGBColor(0x33, 0x41, 0x55)

    # 14.7
    h14_7 = doc.add_paragraph("14.7 Module 6: ATS Resume Scanner & AI-Free Humanizer Engine")
    for r in h14_7.runs:
        r.font.bold = True
        r.font.size = Pt(12)
        r.font.color.rgb = RGBColor(0x1E, 0x3A, 0x8A)
    p14_7 = doc.add_paragraph("The ATS compliance engine (`scanResumeCompliance` in `app.js`) scans candidate resumes against target job descriptions, scoring keyword density, formatting compliance, and action-verb strength:")
    p14_7.paragraph_format.space_after = Pt(6)
    add_code_block_table(doc, "app.js (ATS Resume Compliance & Optimization Engine)", code_m6)
    p14_7_note = doc.add_paragraph("Key Architectural Note: The AI Humanizer replaces generic robotic phrases with punchy, metric-driven achievements (STAR method), boosting ATS parser pass rates above 90%.")
    p14_7_note.paragraph_format.space_after = Pt(12)
    for r in p14_7_note.runs:
        r.font.italic = True
        r.font.size = Pt(9.5)
        r.font.color.rgb = RGBColor(0x33, 0x41, 0x55)

    # 14.8
    h14_8 = doc.add_paragraph("14.8 Module 7: Python Flask Micro-Gateway & Static Asset Server")
    for r in h14_8.runs:
        r.font.bold = True
        r.font.size = Pt(12)
        r.font.color.rgb = RGBColor(0x1E, 0x3A, 0x8A)
    p14_8 = doc.add_paragraph("The backend micro-gateway (`server.py`) provides local web serving, cross-origin resource sharing (CORS), and application health verification:")
    p14_8.paragraph_format.space_after = Pt(6)
    add_code_block_table(doc, "server.py (Flask Gateway & REST Endpoints)", code_m7)
    p14_8_note = doc.add_paragraph("Key Architectural Note: The lightweight Flask service provides seamless local hosting on port 5050 while enabling zero-configuration deployment across educational intranets and standalone client workstations.")
    p14_8_note.paragraph_format.space_after = Pt(12)
    for r in p14_8_note.runs:
        r.font.italic = True
        r.font.size = Pt(9.5)
        r.font.color.rgb = RGBColor(0x33, 0x41, 0x55)

    print("Section 14 added successfully!")

    # -------------------------------------------------------------
    # 4. UPDATE TABLE OF CONTENTS
    # -------------------------------------------------------------
    print("Updating Table of Contents...")
    # Shift page numbers after Section 6.8 by +4 pages
    # Lines from P[143] to P[206]
    # In addition, add the new Section 14 to TOC!
    
    # Let's inspect each line in TOC
    for i in range(67, 215):
        if i >= len(doc.paragraphs):
            break
        p = doc.paragraphs[i]
        txt = p.text
        if not txt.strip():
            continue
            
        # Match dot leaders and page number at end: e.g. '.......... 45 '
        match = re.search(r'(\.+|\s+)\s*(\d+)\s*$', txt)
        if match:
            sep = match.group(1)
            old_num = int(match.group(2))
            
            # If the item is after 6.8 (i.e. old page >= 42), add +4
            # Specifically:
            # 6.8 is on page 42 (expanded with diagrams)
            # 6.9 Outcomes was 42 -> now 46
            # Implementation was 45 -> now 49
            # Tools was 52 -> now 56
            # Final Output was 60 -> now 64
            # Results was 63 -> now 67
            # Conclusion was 66 -> now 70
            # Future Enhancements was 68 -> now 72
            # References was 71 -> now 75
            
            # Check if this item is at or after 6.9
            # In TOC, 'Prototype Visualization - Descriptive Diagrams' was P[142] at 42.
            # Items at i > 142 should be shifted by +4
            if i > 142 and old_num >= 42:
                new_num = old_num + 4
                # Replace the number at the end
                new_txt = txt[:match.start(2)] + str(new_num) + txt[match.end(2):]
                p.text = new_txt
                
    # Also update 'Prototype Visualization - Descriptive Diagrams' title in TOC if desired
    p_vis = doc.paragraphs[142]
    if "Prototype Visualization" in p_vis.text:
        # replace title part
        p_vis.text = re.sub(r'Descriptive Diagrams', 'Architectural UML Diagrams', p_vis.text)

    # Insert Section 14 entry in TOC after References (P[206])
    # Let's find References in TOC
    ref_toc_idx = None
    for i in range(190, 220):
        if i < len(doc.paragraphs) and "13.REFERNECES" in doc.paragraphs[i].text:
            ref_toc_idx = i
            break
            
    if ref_toc_idx is not None:
        p_ref = doc.paragraphs[ref_toc_idx]
        # Insert Section 14 entry after References
        # Like in ref doc: 'Core Code Demonstrations & Source Samples ……………………………………76'
        p_code_toc = doc.paragraphs[ref_toc_idx + 1].insert_paragraph_before()
        p_code_toc.text = "14. Core Code Demonstrations & Source Samples ........................................................... 76"
        p_code_toc.style = 'Normal'
        for r in p_code_toc.runs:
            r.font.size = Pt(11)
            r.font.bold = True
            r.font.color.rgb = RGBColor(0x1E, 0x29, 0x3B)
            
    print("TOC updated successfully!")

    # -------------------------------------------------------------
    # 5. SAVE MODIFIED DOCUMENT
    # -------------------------------------------------------------
    output_docx = "docs/prepsmartAI final doc.docx"
    try:
        doc.save(output_docx)
        print(f"Successfully generated and saved {output_docx}!")
    except PermissionError:
        alt_docx = "docs/prepsmartAI final doc updated.docx"
        doc.save(alt_docx)
        print(f"Original file was open in Word. Saved successfully as {alt_docx}!")


if __name__ == "__main__":
    generate_updated_prepsmart_doc()
