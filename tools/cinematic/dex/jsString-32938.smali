.method static jsString(Ljava/lang/String;)Ljava/lang/String;
    .registers 3

    .line 356
    # 3.29.38 : littéral JavaScript sûr (JSONObject.quote + U+2028/U+2029), chaîne vide pour null
    if-nez p0, :cond_4

    const-string p0, ""

    :cond_4
    invoke-static {p0}, Lorg/json/JSONObject;->quote(Ljava/lang/String;)Ljava/lang/String;

    move-result-object p0

    const-string v0, "\u2028"

    const-string v1, "\\u2028"

    invoke-virtual {p0, v0, v1}, Ljava/lang/String;->replace(Ljava/lang/CharSequence;Ljava/lang/CharSequence;)Ljava/lang/String;

    move-result-object p0

    const-string v0, "\u2029"

    const-string v1, "\\u2029"

    invoke-virtual {p0, v0, v1}, Ljava/lang/String;->replace(Ljava/lang/CharSequence;Ljava/lang/CharSequence;)Ljava/lang/String;

    move-result-object p0

    return-object p0
.end method


