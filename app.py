import time
import requests
import xml.etree.ElementTree as ET
from flask import Flask, render_template, jsonify, request
from bs4 import BeautifulSoup

app = Flask(__name__)

# Cache configuration
FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
cache = {
    "data": None,
    "last_updated": 0
}
CACHE_DURATION = 600  # 10 minutes

def parse_release_notes():
    try:
        response = requests.get(FEED_URL, timeout=10)
        response.raise_for_status()
    except Exception as e:
        # Fallback to older cache if fetch fails, or raise
        if cache["data"]:
            return cache["data"], True
        raise e

    # Parse XML
    root = ET.fromstring(response.content)
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries = root.findall('atom:entry', ns)
    parsed_updates = []
    
    for entry in entries:
        title = entry.find('atom:title', ns)
        date_str = title.text if title is not None else "Unknown Date"
        
        updated_elem = entry.find('atom:updated', ns)
        updated_time = updated_elem.text if updated_elem is not None else ""
        
        link_elem = entry.find('atom:link', ns)
        link = link_elem.attrib.get('href', '') if link_elem is not None else ''
        
        content_elem = entry.find('atom:content', ns)
        html_content = content_elem.text if content_elem is not None else ''
        
        # Parse content HTML to split into individual updates
        soup = BeautifulSoup(html_content, 'html.parser')
        
        current_type = "Update"
        current_blocks = []
        
        # We group elements between h3 tags
        for child in soup.children:
            if child.name is None:  # Text node / comment
                continue
            
            if child.name in ['h3', 'h2', 'h4']:
                # Save previous update if there was any content
                if current_blocks:
                    content_html = "".join(str(b) for b in current_blocks)
                    content_text = "".join(b.get_text() if hasattr(b, 'get_text') else str(b) for b in current_blocks).strip()
                    parsed_updates.append({
                        "date": date_str,
                        "timestamp": updated_time,
                        "type": current_type,
                        "html": content_html,
                        "text": content_text,
                        "link": link
                    })
                    current_blocks = []
                current_type = child.get_text().strip()
            else:
                current_blocks.append(child)
                
        # Add the remaining/last block
        if current_blocks:
            content_html = "".join(str(b) for b in current_blocks)
            content_text = "".join(b.get_text() if hasattr(b, 'get_text') else str(b) for b in current_blocks).strip()
            parsed_updates.append({
                "date": date_str,
                "timestamp": updated_time,
                "type": current_type,
                "html": content_html,
                "text": content_text,
                "link": link
            })
            
    # Cache the result
    cache["data"] = parsed_updates
    cache["last_updated"] = time.time()
    return parsed_updates, False

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/release-notes")
def get_release_notes():
    force_refresh = request.args.get("force", "false").lower() == "true"
    now = time.time()
    
    if force_refresh or not cache["data"] or (now - cache["last_updated"] > CACHE_DURATION):
        try:
            data, used_stale = parse_release_notes()
            return jsonify({
                "success": True,
                "source": "live" if not used_stale else "stale_fallback",
                "last_updated": cache["last_updated"],
                "data": data
            })
        except Exception as e:
            return jsonify({
                "success": False,
                "error": str(e)
            }), 500
    else:
        return jsonify({
            "success": True,
            "source": "cache",
            "last_updated": cache["last_updated"],
            "data": cache["data"]
        })

if __name__ == "__main__":
    app.run(debug=True, port=5000)
