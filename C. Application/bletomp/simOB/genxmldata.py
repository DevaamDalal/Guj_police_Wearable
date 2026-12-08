import uuid

service_uuid = "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
char_uuid = "beb5483e-36e1-4688-b7f5-ea07361b26a8"

xml_content = f'<?xml version="1.0" encoding="UTF-8"?>\n'
xml_content += f'<Service uuid="{service_uuid}" name="Sensor Array System">\n'
xml_content += f'    <Characteristic uuid="{char_uuid}" name="60 Sensor Array">\n'
xml_content += '        <Properties>\n            <Read Mandatory="true" />\n            <Notify Mandatory="true" />\n        </Properties>\n'
xml_content += '        <Value>\n'

for i in range(1, 61):
    xml_content += f'            <Field name="Sensor {i}"><Format>uint16</Format></Field>\n'

xml_content += '        </Value>\n    </Characteristic>\n</Service>'

with open("sensor_def.xml", "w") as f:
    f.write(xml_content)

print("File 'sensor_def.xml' created successfully!")