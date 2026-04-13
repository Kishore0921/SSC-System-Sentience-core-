import os
import time
import math

def calculate_entropy(data_string):
    if not data_string:
        return 0
    entropy = 0
    for x in range(256):
        p_x = float(data_string.count(chr(x)))/len(data_string)
        if p_x > 0:
            entropy += - p_x*math.log(p_x, 2)
    return entropy

def analyze_entropy(files):
    # files is a dict of filename -> content
    results = {}
    for filename, content in files.items():
        results[filename] = calculate_entropy(content)
        
    # generate heatmap data (dummy layout for frontend)
    heatmap = []
    for i, (fname, ent) in enumerate(results.items()):
        heatmap.append({
            "name": fname,
            "value": ent,
            "x": i % 10,
            "y": i // 10
        })
        
    return {
        "file_entropy": results,
        "heatmap_data": heatmap,
        "average_entropy": sum(results.values()) / len(results) if results else 0
    }
