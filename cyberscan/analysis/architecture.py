def detect_patterns(files):
    patterns = {
        "MVC": False,
        "Microservices": False,
        "Monolith": True,
        "REST API": False
    }
    
    violations = []
    
    for filename in files.keys():
        if "controllers/" in filename or "views/" in filename or "models/" in filename:
            patterns["MVC"] = True
        if "routes" in filename or "api" in filename:
            patterns["REST API"] = True
            
    if patterns["MVC"] and patterns["REST API"]:
        patterns["Monolith"] = False

    # Dummy violations
    if not patterns["MVC"] and not patterns["REST API"]:
        violations.append("Lack of clear architectural boundaries")
    if any(".env" in f for f in files.keys()):
        violations.append("Secrets checked into repository (.env found)")
        
    return {
        "detected_patterns": [k for k, v in patterns.items() if v],
        "violations": violations
    }
