package com.fahimzahin.gitscope.controller;

import com.fahimzahin.gitscope.dto.RepositoryProjectMetadata;
import com.fahimzahin.gitscope.service.GitHubRepositoryMetadataService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/github/repositories")
public class GitHubRepositoryMetadataController {
    private final GitHubRepositoryMetadataService service;

    public GitHubRepositoryMetadataController(GitHubRepositoryMetadataService service) {
        this.service = service;
    }

    @GetMapping("/{owner}/{repository}/metadata")
    public RepositoryProjectMetadata metadata(@PathVariable("owner") String owner, @PathVariable("repository") String repository) {
        return service.getMetadata(owner, repository);
    }
}
