import os
import re
import html
import json
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

CACHE_FILE = 'feed_cache.xml'
TWEETS_FILE = 'simulated_tweets.json'
FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def clean_html_for_tweet(html_str):
    # Remove HTML tags
    text = re.sub(r'<[^>]+>', '', html_str)
    # Decode HTML entities
    text = html.unescape(text)
    # Normalize whitespaces
    text = re.sub(r'\s+', ' ', text).strip()
    return text

def parse_feed_xml(xml_content):
    try:
        root = ET.fromstring(xml_content)
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        entries = root.findall('atom:entry', ns)
        
        all_updates = []
        
        for idx, entry in enumerate(entries):
            title = entry.find('atom:title', ns)
            date_str = title.text if title is not None else "Unknown Date"
            
            link_elem = entry.find('atom:link', ns)
            link = ""
            if link_elem is not None:
                link = link_elem.attrib.get('href', '')
                
            updated_elem = entry.find('atom:updated', ns)
            updated_date = updated_elem.text if updated_elem is not None else ""
            
            content_elem = entry.find('atom:content', ns)
            content_html = content_elem.text if content_elem is not None else ""
            
            # Parse individual updates by splitting on <h3> tags
            parts = re.split(r'(<h3>.*?</h3>)', content_html)
            
            # If there's content before the first h3, add it as General
            if parts and parts[0].strip():
                intro = parts[0].strip()
                # Check if it has any actual text
                if re.search(r'\w', re.sub(r'<[^>]+>', '', intro)):
                    plain_txt = clean_html_for_tweet(intro)
                    update_id = f"up-{idx}-intro"
                    all_updates.append({
                        'id': update_id,
                        'date': date_str,
                        'updated_raw': updated_date,
                        'type': 'General',
                        'content_html': intro,
                        'content_plain': plain_txt,
                        'link': link
                    })
                    
            for i in range(1, len(parts), 2):
                heading = parts[i]
                body = parts[i+1] if i+1 < len(parts) else ""
                
                type_name = re.sub(r'<[^>]+>', '', heading).strip()
                # Capitalize first letter of type
                type_name = type_name.capitalize() if type_name else "General"
                
                plain_txt = clean_html_for_tweet(body)
                update_id = f"up-{idx}-{i}"
                
                all_updates.append({
                    'id': update_id,
                    'date': date_str,
                    'updated_raw': updated_date,
                    'type': type_name,
                    'content_html': body.strip(),
                    'content_plain': plain_txt,
                    'link': link
                })
                
        return all_updates
    except Exception as e:
        print(f"Error parsing XML: {e}")
        return []

def get_feed_data(force_refresh=False):
    # Check if cache exists and is fresh (less than 1 hour old)
    cache_exists = os.path.exists(CACHE_FILE)
    use_cache = False
    
    if cache_exists and not force_refresh:
        mtime = os.path.getmtime(CACHE_FILE)
        age_seconds = datetime.now().timestamp() - mtime
        if age_seconds < 3600: # 1 hour
            use_cache = True
            
    if use_cache:
        print("Using cached feed data...")
        with open(CACHE_FILE, 'r', encoding='utf-8') as f:
            xml_content = f.read()
    else:
        print("Fetching fresh feed data...")
        try:
            req = urllib.request.Request(
                FEED_URL, 
                headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}
            )
            with urllib.request.urlopen(req, timeout=15) as response:
                xml_content = response.read().decode('utf-8')
                
            # Write to cache
            with open(CACHE_FILE, 'w', encoding='utf-8') as f:
                f.write(xml_content)
        except Exception as e:
            print(f"Error fetching feed: {e}")
            # Fallback to cache if it exists, even if expired
            if cache_exists:
                print("Falling back to expired cache...")
                with open(CACHE_FILE, 'r', encoding='utf-8') as f:
                    xml_content = f.read()
            else:
                raise e
                
    return parse_feed_xml(xml_content)

def load_tweets():
    if os.path.exists(TWEETS_FILE):
        try:
            with open(TWEETS_FILE, 'r', encoding='utf-8') as f:
                return json.load(f)
        except:
            return []
    return []

def save_tweet(tweet):
    tweets = load_tweets()
    tweets.insert(0, tweet) # Add new tweet to the beginning
    # Keep only the last 50 tweets
    tweets = tweets[:50]
    with open(TWEETS_FILE, 'w', encoding='utf-8') as f:
        json.dump(tweets, f, indent=2)
    return tweets

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/updates')
def api_updates():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    try:
        updates = get_feed_data(force_refresh)
        mtime = os.path.getmtime(CACHE_FILE) if os.path.exists(CACHE_FILE) else datetime.now().timestamp()
        return jsonify({
            'success': True,
            'updates': updates,
            'cached_at': datetime.fromtimestamp(mtime).strftime("%Y-%m-%d %I:%M:%S %p")
        })
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@app.route('/api/tweets', methods=['GET', 'POST'])
def api_tweets():
    if request.method == 'POST':
        data = request.json or {}
        tweet_text = data.get('text', '').strip()
        update_id = data.get('update_id', '').strip()
        update_type = data.get('update_type', 'General').strip()
        update_date = data.get('update_date', '').strip()
        
        if not tweet_text:
            return jsonify({'success': False, 'error': 'Tweet text cannot be empty'}), 400
            
        new_tweet = {
            'id': f"tweet-{int(datetime.now().timestamp() * 1000)}",
            'text': tweet_text,
            'update_id': update_id,
            'update_type': update_type,
            'update_date': update_date,
            'timestamp': datetime.now().strftime("%b %d, %Y, %I:%M %p")
        }
        
        tweets = save_tweet(new_tweet)
        return jsonify({'success': True, 'tweets': tweets})
    else:
        tweets = load_tweets()
        return jsonify({'success': True, 'tweets': tweets})

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
